import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { mergeLcov, reportCoverage } from "./lcov-coverage";
import { misrunTestFiles } from "./test-shards";

const dir = Bun.argv[2] ?? "coverage";
const read = (name: string): Promise<readonly string[]> =>
  Promise.all(
    [...new Bun.Glob(`shard-*/${name}`).scanSync({ cwd: dir })].map((path) =>
      readFile(join(dir, path), "utf8"),
    ),
  );

const tracked = await Bun.$`git ls-files "*.test.ts"`.text();
const misrun = misrunTestFiles(tracked.trim().split("\n"), await read("junit.xml"));
for (const failure of misrun) {
  process.stderr.write(`${failure}\n`);
}
if (misrun.length > 0) {
  process.exit(1);
}

reportCoverage(mergeLcov(await read("lcov.info")));
