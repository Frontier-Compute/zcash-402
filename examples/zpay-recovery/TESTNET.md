# One payment, two lost replies

I paid for one report on Zcash Testnet and killed both processes twice. Could the buyer get the report back without paying again?

I ran the buyer and merchant locally with a sample report. [Zspend](https://github.com/gustavovalverde/zpay/tree/e9fa860c561d231d5fd7b2c5b713bd95cd62bad3/crates/zspend-runtime) signed the shielded payment. [ZPay](https://github.com/gustavovalverde/zpay/tree/e9fa860c561d231d5fd7b2c5b713bd95cd62bad3) verified it, broadcast it and tracked settlement.

1. **After broadcast.** I withheld the reply and killed the buyer and merchant bridge. On restart, I looked up the original payment. The merchant decrypted the Ironwood output and checked the receiver, amount and memo. Changing the expected memo failed. Restoring it passed.
2. **After delivery was committed.** The merchant saved the report and signed receipt in one SQLite transaction. I killed both processes before the buyer received either. On the first two authenticated retries, the buyer verified the same receipt and got the same report, byte for byte. Retries during evidence export read the cached result again. The ledger showed one credit and one accepted payment.

The wait mattered. ZPay reported `final` while `settled` was still false. I waited for [settlement](https://github.com/gustavovalverde/zpay/blob/e9fa860c561d231d5fd7b2c5b713bd95cd62bad3/docs/adrs/0009-settlement-lifecycle-and-finality.md) and a matching merchant scan before releasing the report. That took just under four hours on this run. A buyer needs a way to come back later.

I used a local Windows build. A field mismatch stopped the first attempt before signing, so I adapted the test client to resume the original invoice. The facilitator restarted separately between the two crashes with its database intact.

The chain can show that a transaction was mined. It took the merchant scan and local records to establish what the payment covered and what the buyer recovered.

The [Python example](README.md) reproduces the two lost replies with synthetic data. It runs without ZPay or a wallet. The TypeScript package still uses fixtures for settlement.
