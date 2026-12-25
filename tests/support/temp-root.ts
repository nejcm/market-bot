import { afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Every tmpdir() call in tests and src lands under this root, so one removal cleans up after them all.
// Why afterAll: `process.on("exit")` never fires under `bun test`.
const tempRoot = mkdtempSync(join(tmpdir(), "market-bot-tests-"));
process.env.TMPDIR = tempRoot;

afterAll(() => {
  rmSync(tempRoot, { recursive: true, force: true });
});
