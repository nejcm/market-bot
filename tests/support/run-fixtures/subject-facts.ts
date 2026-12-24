import { makeReplayFetch } from "../../../src/replay/data-cassette";
import { loadFixture } from "../../../src/replay/fixture-run";
import type { FetchLike } from "../../../src/sources/types";

// Replays a fixture's HTTP with empty peer company facts: each peer costs a full statement derivation.
export async function subjectFactsFetch(name: string, subjectCik: string): Promise<FetchLike> {
  const fixture = await loadFixture(name);
  const replay = makeReplayFetch(fixture.dataCassette, fixture.dir);
  return (input, init) => {
    const url = String(input);
    return url.includes("/companyfacts/") && !url.endsWith(`/CIK${subjectCik}.json`)
      ? Promise.resolve(Response.json({ facts: {} }))
      : replay(input, init);
  };
}
