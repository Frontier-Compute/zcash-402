import { runAll } from "./harness.js";

// Register test suites (import for side effects).
import "./canonical.test.js";
import "./signing_ed25519.test.js";
import "./challenge.test.js";
import "./receipt.test.js";
import "./orchard_scan.test.js";
import "./disclosure.test.js";
import "./dedup_dos.test.js";
import "./zaino_seam.test.js";
import "./devsurface.test.js";
import "./fetch_guard.test.js";

await runAll();
