import { readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { aggregateLcov, reportCoverage } from "./lcov-coverage";

// One worker per physical core: with one per thread, fixture replays run close to the 5 s test timeout.
const workers = Math.max(1, Math.floor(availableParallelism() / 2));
const args = Bun.argv.slice(2);
const shard = args.find((arg) => arg.startsWith("--shard="))?.match(/^--shard=(\d+)\//u)?.[1];
const coverageDir = shard === undefined ? "coverage" : `coverage/shard-${shard}`;

const proc = Bun.spawn(
  [
    "bun",
    "test",
    `--parallel=${workers}`,
    "--timings=tests/timings.json",
    "--coverage",
    "--coverage-reporter=lcov",
    `--coverage-dir=${coverageDir}`,
    "--reporter=junit",
    `--reporter-outfile=${coverageDir}/junit.xml`,
    ...args,
  ],
  {
    stdout: "inherit",
    stderr: "inherit",
  },
);

const exitCode = await proc.exited;
if (exitCode !== 0) {
  process.exit(exitCode);
}

// A shard covers part of the suite; merge-test-shards.ts gates the merged reports.
if (shard === undefined) {
  reportCoverage(aggregateLcov(await readFile(`${coverageDir}/lcov.info`, "utf8")));
}
