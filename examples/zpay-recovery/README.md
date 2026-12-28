# Recovering a paid order after two lost replies

If the buyer never gets a reply, can it still pick up the same report without paying again?

Run this from the repository root with Python 3.11 or later and SQLite 3.37 or later. Use a virtual environment for the dependency.

```sh
python -m pip install cryptography==46.0.7
python -B examples/zpay-recovery/test_recovery.py
```

Expect 11 tests and `OK`. Once the dependency is installed, the tests run offline.

The first pair of processes dies after the bridge records acceptance and before the buyer gets a reply. The test then supplies a synthetic settled observation for that same order. A second pair dies after SQLite commits the signed receipt and report and before the buyer receives them.

Two fresh buyers each answer a new challenge and verify the merchant signature and report digest. Both must retrieve identical bytes from one row. An order at the same price with a different memo must fail. An ambiguous dispatch stays on hold.

The merchant checks the receiver, exact amount, memo and settlement again after the buyer answers. If settlement slips while the buyer is signing, the merchant withholds even a cached report. Once settlement returns, the buyer gets the original bytes. The ledger still has one credit.

The receipt must match the accepted invoice ID, order digest and transaction ID even if the invoice changes after scanning. The tests also cover concurrent attempts, a missing crash marker, a changed digest, a wrong signing key and a modified receipt.

The memo follows [ZPay’s payment binding](https://github.com/gustavovalverde/zpay/blob/e9fa860c561d231d5fd7b2c5b713bd95cd62bad3/crates/zpay-core/src/binding.rs). See [what I tested separately on Zcash Testnet](TESTNET.md).

This is an offline, single-order example. The observation replaces ZPay and merchant scanning. The keys are public test fixtures, and the buyer and seller share a temporary directory. The example exercises process loss with intact storage. It cannot demonstrate live settlement, key isolation, or recovery from seed alone. It makes no network calls and changes no package behavior.
