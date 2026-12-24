import { violatesResearchOnly } from "../domain/research-language";
import { sourceGap } from "../domain/source-gaps";
import type { SubjectKind } from "../domain/evidence";
import type { SourceGap } from "../domain/sources";
import { isRecord, nonEmptyStringArrayValue, readString } from "../guards";
import { readFigureQuotes } from "../report/figure-quotes";
import {
  WEB_SUBJECT_PROFILE_QUESTION_KEYS,
  WEB_SUBJECT_PROFILE_WITHHELD_MARKER,
  type WebSubjectProfileAnswer,
  type WebSubjectProfileFact,
  type WebSubjectProfileOpenGap,
  readWebSubjectProfileOpenGap,
  unreadableOpenGapsNotice,
} from "./contract";

export const EMPTY_ANSWER: WebSubjectProfileAnswer = { answer: "", sourceIds: [] };
// Profile assembly never resolves references, so a raw token would publish verbatim.
const METRIC_TOKEN = /<<\s*metric\s*:/iu;

// Why: no draft can rewrite this digest, so it is screened where it is produced, by origin (ADR 0001).
// SubjectLabel and companyName are model-authored but out of scope: webSubjectProfileSegments
// Does not scan them, so they cannot fail the gate. This screen covers every scanned string.
export interface ScreenableProfileFields {
  readonly subjectSummary: WebSubjectProfileAnswer;
  readonly questions: Readonly<Record<string, WebSubjectProfileAnswer>>;
  readonly recentMaterialEvents: readonly WebSubjectProfileFact[];
  readonly factLedger: readonly WebSubjectProfileFact[];
  readonly openGaps: readonly WebSubjectProfileOpenGap[];
}

// A failure message can interpolate a provider or model error string, which is external text. It
// Is neither code-assembled enough to assert on nor safe to publish, so a tripping message is
// Replaced entirely; the unscreened detail survives on the transient SourceGap, which is outside
// The report-language scan (ADR 0001).
const WITHHELD_FAILURE_GAP = `Web Subject Profile unavailable; the stage failure detail was ${WEB_SUBJECT_PROFILE_WITHHELD_MARKER}.`;

function parsedOpenGaps(value: unknown): readonly WebSubjectProfileOpenGap[] {
  const items: readonly unknown[] = Array.isArray(value) ? value : [];
  const readable = items.flatMap((item) => readWebSubjectProfileOpenGap(item) ?? []);
  return [
    ...readable.filter((gap) => !METRIC_TOKEN.test(gap.text)),
    ...(readable.length < items.length
      ? [otherGap(unreadableOpenGapsNotice(items.length - readable.length))]
      : []),
  ];
}

export function screenedFailureOpenGap(gap: string): WebSubjectProfileOpenGap {
  return otherGap(violatesResearchOnly(gap) === null ? gap : WITHHELD_FAILURE_GAP);
}

export function otherGap(text: string): WebSubjectProfileOpenGap {
  return { text, topic: "other" };
}

export interface ParsedProfile {
  readonly subjectLabel?: string;
  readonly companyName?: string;
  readonly subjectSummary: WebSubjectProfileAnswer;
  readonly questions: Readonly<Record<string, WebSubjectProfileAnswer>>;
  readonly recentMaterialEvents: readonly WebSubjectProfileFact[];
  readonly factLedger: readonly WebSubjectProfileFact[];
  readonly openGaps: readonly WebSubjectProfileOpenGap[];
}

type AnswerSourceIdFailure =
  | { readonly kind: "missing" }
  | { readonly kind: "unknown"; readonly count: number };

// A single rejected question/fact salvaged out of an otherwise-usable profile. Field paths are
// Code-generated and safe to disclose; model-controlled rejection content is not retained.
export interface ProfileRejection {
  readonly field: string;
  readonly answerSourceIdFailure?: AnswerSourceIdFailure;
}

export function parseProfile(
  content: string,
  subjectKind: SubjectKind,
  webSourceIds: ReadonlySet<string>,
):
  | { readonly profile: ParsedProfile; readonly rejections: readonly ProfileRejection[] }
  | { readonly error: string } {
  const parsed = parseJsonContent(content);
  if (parsed === undefined) {
    return { error: "model output was not valid JSON" };
  }
  if (!isRecord(parsed)) {
    return { error: "model output must be an object" };
  }
  const subjectSummary = readAnswer(parsed.subjectSummary, webSourceIds);
  const subjectSummaryRejections: ProfileRejection[] =
    "error" in subjectSummary
      ? [
          {
            field: "subjectSummary",
            ...(subjectSummary.sourceIdFailure !== undefined
              ? { answerSourceIdFailure: subjectSummary.sourceIdFailure }
              : {}),
          },
        ]
      : [];
  const questions = readQuestions(parsed.questions, subjectKind, webSourceIds);
  if ("error" in questions) {
    return questions;
  }
  const recentMaterialEvents = readFacts(
    parsed.recentMaterialEvents,
    webSourceIds,
    "recentMaterialEvents",
  );
  if ("error" in recentMaterialEvents) {
    return recentMaterialEvents;
  }
  const factLedger = readFacts(parsed.factLedger, webSourceIds, "factLedger");
  if ("error" in factLedger) {
    return factLedger;
  }
  if (factLedger.facts.length === 0) {
    return { error: "factLedger must contain at least one cited fact" };
  }
  const subjectLabel = readString(parsed, "subjectLabel");
  const companyName = readString(parsed, "companyName");
  return {
    profile: withoutSourceIdMarkers({
      subjectSummary: "error" in subjectSummary ? EMPTY_ANSWER : subjectSummary.answer,
      questions: questions.questions,
      recentMaterialEvents: recentMaterialEvents.facts,
      factLedger: factLedger.facts,
      openGaps: parsedOpenGaps(parsed.openGaps),
      ...(subjectLabel !== undefined ? { subjectLabel } : {}),
      ...(companyName !== undefined ? { companyName } : {}),
    }),
    rejections: [
      ...subjectSummaryRejections,
      ...questions.rejections,
      ...recentMaterialEvents.rejections,
      ...factLedger.rejections,
    ],
  };
}

function parseJsonContent(content: string): unknown | undefined {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return undefined;
  }
}

function readQuestions(
  value: unknown,
  subjectKind: SubjectKind,
  webSourceIds: ReadonlySet<string>,
):
  | {
      readonly questions: Readonly<Record<string, WebSubjectProfileAnswer>>;
      readonly rejections: readonly ProfileRejection[];
    }
  | { readonly error: string } {
  if (!isRecord(value)) {
    return { error: "questions must be an object" };
  }
  const entries: [string, WebSubjectProfileAnswer][] = [];
  const rejections: ProfileRejection[] = [];
  for (const key of WEB_SUBJECT_PROFILE_QUESTION_KEYS[subjectKind]) {
    const answer = readAnswer(value[key], webSourceIds);
    if ("error" in answer) {
      // One bad answer costs this question only.
      rejections.push({
        field: `questions.${key}`,
        ...(answer.sourceIdFailure !== undefined
          ? { answerSourceIdFailure: answer.sourceIdFailure }
          : {}),
      });
      entries.push([key, EMPTY_ANSWER]);
      continue;
    }
    entries.push([key, answer.answer]);
  }
  return { questions: Object.fromEntries(entries), rejections };
}

function disallowedSourceIdsOf(
  sourceIds: readonly string[],
  webSourceIds: ReadonlySet<string>,
): readonly string[] {
  return sourceIds.filter((sourceId) => !webSourceIds.has(sourceId));
}

function readAnswer(
  value: unknown,
  webSourceIds: ReadonlySet<string>,
):
  | { readonly answer: WebSubjectProfileAnswer }
  | { readonly error: true; readonly sourceIdFailure?: AnswerSourceIdFailure } {
  if (!isRecord(value)) {
    return { error: true };
  }
  const answer = readString(value, "answer");
  const sourceIds = nonEmptyStringArrayValue(value.sourceIds);
  const disallowedSourceIds = disallowedSourceIdsOf(sourceIds, webSourceIds);
  const unknownSourceIdCount = new Set(disallowedSourceIds).size;
  if (answer === undefined || METRIC_TOKEN.test(answer)) {
    return { error: true };
  }
  if (sourceIds.length === 0) {
    return { error: true, sourceIdFailure: { kind: "missing" } };
  }
  if (unknownSourceIdCount > 0) {
    return {
      error: true,
      sourceIdFailure: { kind: "unknown", count: unknownSourceIdCount },
    };
  }
  const figureQuotes = readFigureQuotes(value.figureQuotes);
  return { answer: { answer, sourceIds, ...(figureQuotes === undefined ? {} : { figureQuotes }) } };
}

function readFacts(
  value: unknown,
  webSourceIds: ReadonlySet<string>,
  field: string,
):
  | {
      readonly facts: readonly WebSubjectProfileFact[];
      readonly rejections: readonly ProfileRejection[];
    }
  | { readonly error: string } {
  if (!Array.isArray(value)) {
    return { error: `${field} must be an array` };
  }
  const facts: WebSubjectProfileFact[] = [];
  const rejections: ProfileRejection[] = [];
  value.forEach((item, index) => {
    if (!isRecord(item)) {
      rejections.push({
        field: `${field}[${index}]`,
      });
      return;
    }
    const claim = readString(item, "claim");
    const sourceIds = nonEmptyStringArrayValue(item.sourceIds);
    const disallowedSourceIds = disallowedSourceIdsOf(sourceIds, webSourceIds);
    if (
      claim === undefined ||
      METRIC_TOKEN.test(claim) ||
      sourceIds.length === 0 ||
      disallowedSourceIds.length > 0
    ) {
      // Per-item rejection: this fact is dropped, but siblings in the same
      // Array are still evaluated. The allowlist check above still
      // Rejects the whole item if any cited id is disallowed — no partial
      // Admission of a mixed valid/invalid sourceIds list (non-negotiable).
      rejections.push({
        field: `${field}[${index}]`,
      });
      return;
    }
    const figureQuotes = readFigureQuotes(item.figureQuotes);
    facts.push({ claim, sourceIds, ...(figureQuotes === undefined ? {} : { figureQuotes }) });
  });
  return { facts, rejections };
}

// Models sometimes echo `[sourceId]` inline; renderers already append the structured refs.
export function withoutSourceIdMarkers<
  T extends ScreenableProfileFields & {
    readonly subjectLabel?: string;
    readonly companyName?: string;
  },
>(profile: T): T {
  const ids = profileSourceIds(profile)
    .map((id) => id.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`))
    .join("|");
  const marker = String.raw`\[\s*(?:${ids})(?:\s*,\s*(?:${ids}))*\s*\]`;
  const markerRun = new RegExp(String.raw`[^\S\r\n]*(?:${marker}[^\S\r\n]*)+`, "gu");
  const strip = (text: string): string => {
    if (ids === "") {
      return text;
    }
    const stripped = text.replaceAll(markerRun, (run: string, offset: number) =>
      /^[\r\n([{]?$/u.test(text[offset - 1] ?? "") ||
      /^[\r\n.,;:!?)\]}"'’”]?$/u.test(text[offset + run.length] ?? "")
        ? ""
        : " ",
    );
    return stripped !== text && stripped.trim() === "" ? "" : stripped;
  };
  const answer = (value: WebSubjectProfileAnswer) => ({ ...value, answer: strip(value.answer) });
  const fact = (value: WebSubjectProfileFact) => ({ ...value, claim: strip(value.claim) });
  return {
    ...profile,
    subjectSummary: answer(profile.subjectSummary),
    questions: Object.fromEntries(
      Object.entries(profile.questions).map(([key, value]) => [key, answer(value)]),
    ),
    recentMaterialEvents: profile.recentMaterialEvents.map(fact),
    factLedger: profile.factLedger.map(fact),
    openGaps: profile.openGaps
      .map((gap) => ({ ...gap, text: strip(gap.text) }))
      .filter((gap) => gap.text !== ""),
    ...(profile.subjectLabel !== undefined ? { subjectLabel: strip(profile.subjectLabel) } : {}),
    ...(profile.companyName !== undefined ? { companyName: strip(profile.companyName) } : {}),
  };
}

export function profileSourceIds(profile: ScreenableProfileFields): readonly string[] {
  return [
    ...new Set([
      ...profile.subjectSummary.sourceIds,
      ...Object.values(profile.questions).flatMap((answer) => answer.sourceIds),
      ...profile.recentMaterialEvents.flatMap((fact) => fact.sourceIds),
      ...profile.factLedger.flatMap((fact) => fact.sourceIds),
    ]),
  ].toSorted();
}

export function profileGap(
  message: string,
  cause: NonNullable<SourceGap["cause"]>,
  evidenceQualityImpact: NonNullable<SourceGap["evidenceQualityImpact"]> = "extended-evidence-cap",
): SourceGap {
  return sourceGap({
    source: "web-subject-profile",
    message,
    provider: "market-bot",
    capability: "extended-evidence",
    cause,
    evidenceQualityImpact,
  });
}
