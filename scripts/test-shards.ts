const TOP_LEVEL_SUITE = /^ {2}<testsuite [^>]*\bfile="([^"]+)"/gmu;

// Lists every test file that did not run in exactly one shard, so a missing report cannot pass.
export function misrunTestFiles(
  expected: readonly string[],
  junitReports: readonly string[],
): readonly string[] {
  const runs = new Map(expected.map((file) => [file, 0]));
  for (const report of junitReports) {
    for (const file of new Set([...report.matchAll(TOP_LEVEL_SUITE)].map((match) => match[1]!))) {
      runs.set(file, (runs.get(file) ?? 0) + 1);
    }
  }
  return [...runs]
    .filter(([, count]) => count !== 1)
    .map(([file, count]) => `${file} ran in ${count} shards, expected 1`);
}
