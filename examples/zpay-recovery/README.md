# Recovering a paid order after two lost replies

If the buyer never gets a reply, can it still pick up the same report without paying again?

Run this from the repository root with Python 3.11 or later, SQLite 3.37 or later and the Python package `cryptography` (tested with 46.0.7).

```sh
python -B examples/zpay-recovery/test_recovery.py
```

The first pair of processes dies after the bridge records acceptance and before the buyer gets a reply. The test then supplies a synthetic settled observation for that same order. A second pair dies after SQLite commits the signed report and before the buyer receives it.

Two fresh buyers each answer a new challenge and verify the merchant signature and report digest. Both must retrieve identical bytes from one row. An order at the same price with a different memo must fail. An ambiguous dispatch stays on hold.

The receipt must match the accepted invoice ID, order digest and transaction ID even if the invoice changes after scanning. The tests also cover concurrent attempts, a missing crash marker, a changed digest, a wrong signing key and a modified receipt.

This is an offline, single-order example. The observation replaces ZPay and merchant scanning. The keys are public test fixtures, and the buyer and seller share a temporary directory. The example exercises process loss with intact storage. It cannot demonstrate live settlement, key isolation, or recovery from seed alone. It makes no network calls and changes no package behavior.
