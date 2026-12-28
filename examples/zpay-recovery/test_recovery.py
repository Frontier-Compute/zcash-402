"""Run with python -B test_recovery.py. No network or wallet dependency."""

import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, redirect_stdout
from unittest.mock import patch

from cryptography.exceptions import InvalidSignature

import recover as r


def setup_order():
    r.write("purchase.lock", {})
    order = dict(
        resource="zpay-e2e/items/shop",
        nonce="A",
        amount=1,
        receiver="test-shop",
        report=r.sha(r.report),
        buyer=r.key("redeem").public_key().public_bytes_raw().hex(),
        merchant=r.key("receipt").public_key().public_bytes_raw().hex(),
    )
    r.write("order", order)
    r.write("invoice", {"payment_id": "fixture-A"})


def prepare_request():
    # Each one-shot guard precedes the corresponding synthetic operation.
    r.write("sign-request", {})
    r.write("signed", dict(txid="test-tx"))
    return dict(
        txid="test-tx",
        payment=r.read("invoice")["payment_id"],
        order=r.sha(r.stable(r.read("order"))),
    )


def accept(request):
    assert request["txid"] == r.read("signed")["txid"]
    assert request["payment"] == r.read("invoice")["payment_id"]
    assert request["order"] == r.sha(r.stable(r.read("order")))
    r.write("dispatch", dict(txid=request["txid"]))
    r.write("accepted", request)


def settle_fixture():
    assert r.read("accepted")["txid"] == r.read("dispatch")["txid"]
    order = r.read("order")
    note = dict(
        txid="test-tx",
        height=20,
        pool="Ironwood",
        action=0,
        amount=1,
        receiver="test-shop",
        memo=r.sha(r.binding(order["resource"], order["nonce"])),
    )
    r.write(
        "observation",
        dict(
            txid="test-tx",
            block="test-block",
            note=note,
            status="final",
            settled=True,
            settledHeight=20,
            confirmations=1001,
        ),
    )


def fake_broadcast():
    accept(prepare_request())
    settle_fixture()


def lose_ack():
    def launch(role):
        return subprocess.Popen(
            [sys.executable, "-B", "-u", str(Path(__file__).resolve()), role],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )

    with launch("bridge") as bridge, launch("payer") as payer:
        try:
            request = payer.stdout.readline()
            assert request
            bridge.stdin.write(request)
            bridge.stdin.flush()
            assert bridge.stdout.readline().strip() == "BROADCAST"
            assert r.read("accepted") == json.loads(request)
            assert bridge.poll() is None and payer.poll() is None
            for proc in (payer, bridge):
                proc.kill()
                assert proc.wait(timeout=10) != 0
        finally:
            for proc in (payer, bridge):
                if proc.poll() is None:
                    proc.kill()


class Recovery(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(temp.name)
        self.enterContext(patch.object(r, "P", Path.cwd()))
        setup_order()

    def test_two_lost_responses(self):
        lose_ack()
        self.assertFalse((r.P / "observation").exists())
        with self.assertRaises(FileExistsError):
            accept(r.read("accepted"))
        settle_fixture()
        with self.assertRaises(FileExistsError):
            fake_broadcast()
        self.assertIsNone(r.cached())
        r.pair(True)
        self.assertTrue(r.read("crash2")["bothKilled"])
        digest = r.sha(r.cached())
        for _ in range(2):
            self.assertEqual(r.pair(False), digest)
        with closing(r.ledger()) as db:
            self.assertEqual(
                db.execute("SELECT count(*) FROM delivery").fetchone(), (1,)
            )

    def test_no_observation_is_not_permission_to_retry(self):
        r.write("sign-request", {})
        r.write("signed", dict(txid="test-tx"))
        r.write("dispatch", dict(txid="test-tx"))
        with self.assertRaises(FileNotFoundError):
            r.inspect_payment()
        with self.assertRaises(FileExistsError):
            fake_broadcast()
        self.assertIsNone(r.cached())

    def test_swapped_invoice_cannot_relabel_a_payment(self):
        fake_broadcast()
        invoice = r.P / "invoice"
        saved = invoice.read_bytes()
        invoice.write_bytes(r.stable(dict(payment_id="fixture-B")))
        with self.assertRaisesRegex(AssertionError, "accepted request mismatch"):
            r.inspect_payment()
        self.assertFalse((r.P / "matched").exists())
        self.assertIsNone(r.cached())
        invoice.write_bytes(saved)
        self.assertTrue(r.inspect_payment()["matched"])
        invoice.write_bytes(r.stable(dict(payment_id="fixture-B")))
        with self.assertRaisesRegex(AssertionError, "accepted request mismatch"):
            r.receipt()
        self.assertIsNone(r.cached())
        invoice.write_bytes(saved)
        self.assertEqual(r.receipt()["payment"], "fixture-A")

    def test_guard_race(self):
        def race(guard):
            barrier = threading.Barrier(8)

            def attempt(i):
                barrier.wait(timeout=10)
                try:
                    r.write(guard, i)
                    return 1
                except FileExistsError:
                    return 0

            with ThreadPoolExecutor(max_workers=8) as pool:
                self.assertEqual(sum(pool.map(attempt, range(8))), 1)

        for name in ("prepare", "sign-request", "verify", "dispatch"):
            race(name)

    def test_same_price_wrong_order_and_unsettled(self):
        fake_broadcast()
        actual = r.read("observation")
        other = json.loads(r.stable(actual))
        other["note"]["memo"] = r.sha(r.binding(r.read("order")["resource"], "B"))
        original = r.read
        with patch.object(r, "read") as getter:
            getter.side_effect = (
                lambda name: other if name == "observation" else original(name)
            )
            with self.assertRaisesRegex(AssertionError, "merchant memo mismatch"):
                r.inspect_payment()
            self.assertFalse((r.P / "matched").exists())
            other = actual | dict(settled=False)
            with self.assertRaises(AssertionError):
                r.inspect_payment()
        self.assertTrue(r.inspect_payment()["matched"])
        self.assertIsNone(r.cached())

    def reject_note(self, field, value, reason):
        observed = r.read("observation")
        changed = observed | {"note": observed["note"] | {field: value}}
        path = r.P / "observation"
        path.write_bytes(r.stable(changed))
        with self.assertRaisesRegex(AssertionError, reason):
            r.inspect_payment()
        self.assertFalse((r.P / "matched").exists())
        self.assertIsNone(r.cached())
        path.write_bytes(r.stable(observed))

    def test_wrong_receiver(self):
        fake_broadcast()
        self.reject_note("receiver", "another-shop", "receiver mismatch")
        self.assertTrue(r.inspect_payment()["matched"])

    def test_wrong_amount(self):
        fake_broadcast()
        for amount in (0, 2, True, 1.0):
            with self.subTest(amount=amount):
                self.reject_note("amount", amount, "amount mismatch")
        self.assertTrue(r.inspect_payment()["matched"])

    def regress_during_challenge(self, first, change, reason):
        path = r.P / "observation"
        original = path.read_bytes()
        output = io.StringIO()

        def answer():
            token = json.loads(output.getvalue())
            path.write_bytes(r.stable(json.loads(original) | change))
            return r.sign("redeem", token)

        try:
            with redirect_stdout(output), patch("builtins.input", side_effect=answer):
                # Don't wait at the crash barrier if the merchant incorrectly commits.
                with patch.object(time, "sleep", side_effect=RuntimeError("unexpected commit")):
                    with self.assertRaisesRegex(AssertionError, reason):
                        r.redeem(first)
            lines = output.getvalue().splitlines()
            self.assertEqual(len(lines), 1, "only the buyer challenge may leave")
            self.assertIn("nonce", json.loads(lines[0]))
        finally:
            path.write_bytes(original)

    def test_settlement_regression_before_credit(self):
        fake_broadcast()
        self.regress_during_challenge(True, {"settled": False}, "not settled")
        self.assertIsNone(r.cached())
        r.pair(True)
        self.assertEqual(r.pair(False), r.sha(r.cached()))

    def test_settlement_regression_before_cached_delivery(self):
        fake_broadcast()
        r.pair(True)
        saved = r.cached()
        for change, reason in [
            ({"settled": False}, "not settled"),
            ({"status": "mined"}, "not final"),
            ({"settledHeight": 19}, "settled height"),
            ({"confirmations": 0}, "no confirmations"),
        ]:
            with self.subTest(change=change):
                self.regress_during_challenge(False, change, reason)
                self.assertEqual(r.cached(), saved)
        self.assertEqual(r.pair(False), r.sha(saved))
        with closing(r.ledger()) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM delivery").fetchone(), (1,))

    def test_commit_survives_without_marker(self):
        fake_broadcast()
        r.inspect_payment()
        body = r.receipt()
        blob = r.stable(
            dict(
                receipt=body,
                signature=r.sign("receipt", body),
                report=r.report.decode(),
            )
        )
        with closing(r.ledger()) as db:
            db.execute("BEGIN IMMEDIATE")
            r.put(db, body, blob)
            with self.assertRaises(sqlite3.IntegrityError):
                r.put(db, body | dict(payment="other"), blob)
            with self.assertRaises(sqlite3.IntegrityError):
                r.put(db, body | dict(txid="other"), blob)
        self.assertFalse((r.P / "crash2").exists())
        self.assertEqual(r.pair(False), r.sha(blob))
        with closing(r.ledger()) as db:
            db.execute("UPDATE delivery SET digest='changed'")
        with self.assertRaises(AssertionError):
            r.cached()

    def test_wrong_signer_and_modified_receipt(self):
        fake_broadcast()
        r.inspect_payment()
        body = r.receipt()
        with self.assertRaises(InvalidSignature):
            r.verify("buyer", body, r.sign("receipt", body))
        with self.assertRaises(InvalidSignature):
            r.verify(
                "merchant", body | dict(report="different"), r.sign("receipt", body)
            )


if __name__ == "__main__":
    if sys.argv[1:] == ["bridge"]:
        accept(json.loads(input()))
        print("BROADCAST", flush=True)
        time.sleep(60)
    elif sys.argv[1:] == ["payer"]:
        print(json.dumps(prepare_request()), flush=True)
        input()
    else:
        unittest.main(verbosity=2)
