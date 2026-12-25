# Bun only, and run files are the record

**Platform.** Everything runs on Bun and TypeScript with `oxlint` and `oxfmt`. Node, ESLint, Prettier and Biome stay out so there is one toolchain. The external Codex CLI may need Node; the app does not. Codex runs in an empty temporary directory, read-only, ignoring user configuration, so a local setup cannot change a run.

**Files are canonical.** A run is a directory under `data/runs/`. The SQLite index and the history files are copies built from it, so no result depends on SQLite working: readers warn and read the files. The price is slower reads and an occasional full rebuild. Being rebuildable is not permission to delete: a rebuild can cost provider calls.

- A run directory is published complete, by rename. Scoring, Calibration, index and history writes share one lock because runs can overlap.
- The index is never created or migrated automatically. A schema change needs a version bump and an explicit `index rebuild`.
- `data/console/console.sqlite` holds the user's Watchlists, Run Notes and Pins. It is the one database that cannot be rebuilt, so it is separate, and no rebuild or prune touches it.
- A failed final synthesis or finalize step keeps its evidence and the rejected draft, but no `report.json`, so it can be diagnosed and is never mistaken for a report.
- Deep equity saves its normalized evidence in one bundle. There is no fallback to the older separate files, so there is one authority and one read path.

**Absent, malformed and zero are different.** Old artifacts must stay readable, so readers are tolerant, but they say what they dropped. An unknown cost stays absent, never zero, and makes the run total absent.
