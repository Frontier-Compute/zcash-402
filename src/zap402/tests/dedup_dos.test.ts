import assert from "node:assert/strict";

import { DedupStoreFullError, InMemoryDedupStore } from "../dedup_store.js";
import { test } from "./harness.js";

test("reserveCmx is insert-if-absent: a note settles at most once (AR1-A5)", async () => {
  const store = new InMemoryDedupStore();
  assert.equal(await store.reserveCmx("cmx-1", 60_000), true);
  assert.equal(await store.reserveCmx("cmx-1", 60_000), false);
});

test("reserveNonce detects replay", async () => {
  const store = new InMemoryDedupStore();
  assert.equal(await store.reserveNonce("n1", 60_000), true);
  assert.equal(await store.reserveNonce("n1", 60_000), false);
});

test("release rolls back a reservation so an honest retry can proceed", async () => {
  const store = new InMemoryDedupStore();
  assert.equal(await store.reserveNonce("n1", 60_000), true);
  await store.releaseNonce("n1");
  assert.equal(await store.reserveNonce("n1", 60_000), true);
});

test("store fails closed when full (AR3-S2)", async () => {
  const store = new InMemoryDedupStore(2);
  assert.equal(await store.reserveNonce("a", 60_000), true);
  assert.equal(await store.reserveNonce("b", 60_000), true);
  await assert.rejects(() => store.reserveNonce("c", 60_000), DedupStoreFullError);
});

test("expired entries are swept and free capacity", async () => {
  const store = new InMemoryDedupStore(1);
  assert.equal(await store.reserveNonce("a", -1), true); // already expired
  assert.equal(await store.reserveNonce("b", 60_000), true); // sweep frees the slot
});
