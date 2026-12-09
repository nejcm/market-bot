import { dirname } from "node:path";
import { readCodeVersion } from "./code-version";

export interface ExportProducer {
  readonly gitSha: string;
  readonly dirty: boolean;
}

export interface ExportEnvelope<Kind extends string> {
  readonly kind: Kind;
  readonly version: 1;
  readonly generatedAt: string;
  readonly producer: ExportProducer;
}

// Reads the checkout this file lives in, not the cwd: export consumers spawn from outside the repo.
export function readExportProducer(): ExportProducer {
  const code = readCodeVersion(dirname(import.meta.dir));
  return { gitSha: code.commit ?? "unknown", dirty: code.dirty };
}
