"""Local ZPay delivery drill. Only synthetic orders, payments and test keys."""

from pathlib import Path
import hashlib
import json
import os
import secrets
import sqlite3
import subprocess as sp
import sys
import time
from contextlib import closing

from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

if not __debug__:
    raise RuntimeError("Run the example without -O")

# The test runner creates a separate temporary working directory for each test.
P = Path.cwd()
report = b'{"report":"A","version":1,"value":17}\n'


def stable(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def sha(b):
    return hashlib.sha256(b).hexdigest()


def write(name, value):
    with (P / name).open("xb") as f:
        f.write(stable(value))
        f.flush()
        os.fsync(f.fileno())


def read(name):
    return json.loads((P / name).read_bytes())


def key(role):
    # Public, deterministic test keys. Never use these for actual orders.
    return Ed25519PrivateKey.from_private_bytes(
        hashlib.sha256(("fixture-only/" + role).encode()).digest()
    )


def binding(resource, nonce):
    r = resource.encode()
    challenge = b"\0".join(
        [b"zpay/v1/challenge", b"shop", b"\x01", b"\x02", r, nonce.encode()]
    )
    return (
        b"\xff\x02"
        + hashlib.sha256(challenge).digest()
        + hashlib.sha256(b"zpay/v1/resource\0" + r).digest()
    ).ljust(512, b"\0")


def accepted_request(order, txid):
    expected = dict(
        txid=txid,
        payment=read("invoice")["payment_id"],
        order=sha(stable(order)),
    )
    assert read("accepted") == expected, "accepted request mismatch"
    assert read("dispatch")["txid"] == read("signed")["txid"] == txid
    return expected


def inspect_payment():
    # This fixture takes the place of merchant decryption and the Testnet oracle.
    observation = read("observation")
    order = read("order")
    accepted_request(order, observation["txid"])
    expected = binding(order["resource"], order["nonce"])
    note = observation["note"]
    assert observation["txid"] == note["txid"]
    assert note["receiver"] == order["receiver"], "receiver mismatch"
    # JSON booleans and floats can compare equal to an integer in Python.
    assert type(note["amount"]) is int, "amount mismatch"
    assert note["amount"] == order["amount"], "amount mismatch"
    assert note["memo"] == sha(expected), "merchant memo mismatch"
    assert observation["status"] == "final", "not final"
    assert observation["settled"] is True, "not settled"
    assert observation["settledHeight"] >= note["height"], "settled height below payment"
    assert observation["confirmations"] >= 1, "no confirmations"
    match = dict(txid=observation["txid"], block=observation["block"], note=note)
    if not (P / "matched").exists():
        write("matched", match)
    assert read("matched") == match
    return dict(matched=True, settled=True, confirmations=observation["confirmations"])


def sign(role, b):
    return key(role).sign(stable(b)).hex()


def verify(identity, b, sig):
    Ed25519PublicKey.from_public_bytes(bytes.fromhex(read("order")[identity])).verify(
        bytes.fromhex(sig), stable(b)
    )


def receipt():
    o = read("order")
    note = read("matched")
    accepted = accepted_request(o, note["txid"])
    return dict(
        **accepted,
        output=note["note"],
        block=note["block"],
        report=o["report"],
        buyer=o["buyer"],
    )


def ledger():
    db = sqlite3.connect(P / "merchant.sqlite", isolation_level=None, timeout=15)
    db.execute("PRAGMA synchronous=FULL")
    db.execute(
        "CREATE TABLE IF NOT EXISTS delivery (txid TEXT, pool TEXT, idx INTEGER, payment TEXT UNIQUE NOT NULL, payload BLOB NOT NULL, digest TEXT NOT NULL, committed REAL NOT NULL, PRIMARY KEY(txid,pool,idx)) STRICT"
    )
    return db


def stored(db, payment):
    rows = db.execute(
        "SELECT payload,digest,txid,pool,idx,payment FROM delivery"
    ).fetchall()
    if not rows:
        return None
    assert len(rows) == 1
    blob, digest, tid, pool, idx, order = rows[0]
    assert order == payment and sha(blob) == digest
    r = json.loads(blob)["receipt"]
    assert (r["payment"], r["txid"], r["output"]["pool"], r["output"]["action"]) == (
        order,
        tid,
        pool,
        idx,
    )
    return blob


def put(db, body, blob):
    db.execute(
        "INSERT INTO delivery VALUES(?,?,?,?,?,?,?)",
        (
            body["txid"],
            body["output"]["pool"],
            body["output"]["action"],
            body["payment"],
            blob,
            sha(blob),
            time.time(),
        ),
    )
    db.execute("COMMIT")


def cached():
    db = ledger()
    try:
        return stored(db, read("invoice")["payment_id"])
    finally:
        db.close()


def redeem(first):
    inspect_payment()
    body = receipt()
    token = dict(
        payment=body["payment"], order=body["order"], nonce=secrets.token_hex(32)
    )
    print(json.dumps(token), flush=True)
    verify("buyer", token, input().strip())
    with closing(ledger()) as db:
        db.execute("BEGIN IMMEDIATE")
        prior = stored(db, body["payment"])
        # The buyer took time to reply and the database lock may have taken time too.
        # Recheck the same order after both waits, even on a cache hit.
        inspect_payment()
        assert receipt() == body, "order changed during authentication"
        if first:
            assert not prior
            blob = stable(
                dict(receipt=body, signature=sign("receipt", body), report=report.decode())
            )
            put(db, body, blob)
        else:
            assert prior
            assert json.loads(prior)["receipt"] == body
    if first:
        print("COMMITTED", flush=True)
        time.sleep(300)
    else:
        print(prior.decode(), flush=True)


def buyer():
    t = json.loads(input())
    assert t["payment"] == read("invoice")["payment_id"] and t["order"] == sha(
        stable(read("order"))
    )
    print(sign("redeem", t), flush=True)
    payload = input().encode()
    d = json.loads(payload)
    verify("merchant", d["receipt"], d["signature"])
    assert (
        d["receipt"] == receipt()
        and d["report"].encode() == report
        and sha(report) == d["receipt"]["report"]
    )
    print(sha(payload), flush=True)


def pair(first):
    def child(arg):
        return sp.Popen(
            [sys.executable, "-B", "-u", str(Path(__file__).resolve()), arg],
            stdin=sp.PIPE,
            stdout=sp.PIPE,
            text=True,
        )

    m = child("release" if first else "cached")
    b = child("buyer")
    try:
        t = m.stdout.readline()
        assert t and t.startswith("{")
        b.stdin.write(t)
        b.stdin.flush()
        proof = b.stdout.readline()
        assert proof.strip()
        m.stdin.write(proof)
        m.stdin.flush()
        ack = m.stdout.readline().strip()
        if first:
            assert ack == "COMMITTED" and m.poll() is None and b.poll() is None
            assert cached()
            b.kill()
            m.kill()
            bc = b.wait()
            mc = m.wait()
            assert bc != 0 and mc != 0
            write(
                "crash2",
                dict(
                    bothKilled=True,
                    response=False,
                    time=time.time(),
                    buyerExit=bc,
                    sellerExit=mc,
                ),
            )
            return
        assert ack.startswith("{")
        b.stdin.write(ack + "\n")
        b.stdin.flush()
        result = b.stdout.readline().strip()
        assert result == sha(cached()) and m.wait() == b.wait() == 0
        return result
    finally:
        for p in [m, b]:
            if p.poll() is None:
                p.kill()
                p.wait()
            p.stdin.close()
            p.stdout.close()


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "buyer":
        buyer()
    elif mode in ("release", "cached"):
        redeem(mode == "release")
    else:
        raise ValueError("unknown role")
