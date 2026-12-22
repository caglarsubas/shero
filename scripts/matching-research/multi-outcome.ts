// Offline probability heads. These functions see only current, authorized
// inputs. Neither the replay nor the case catalog is needed to make a decision.
import type { Calibrator } from "./calibration";
import type { Snapshot } from "./dynamic";
import { weakerFit } from "./hybrid";
import {
  providers,
  languageScores,
  type LanguageScorer,
  type Target,
} from "./multi-language";
import {
  applyPlatt,
  fitLogistic,
  fitPlatt,
  predictLogistic,
} from "./multi-statistics";
import { reciprocal, type Member } from "./preferences";
import { opportunityCredits } from "./proactive";
import { optimizeProtected } from "./protected";
import type { Signal } from "./uncertainty-fixtures";
import type { OpportunityRecord } from "./underserved";

export const estimators = ["statistical", ...providers, "stack"] as const;
type Estimator = (typeof estimators)[number];
type Inputs = { structured: number[]; language: number[] };
export type Examples = Record<Target, (Inputs & { label: boolean })[]>;
export type CurrentEvidence = {
  people: Member[];
  signals: Signal[];
  notes: string[];
  pair: (a: number, b: number) => string;
  now: number;
};
export function perTarget<T>(build: (target: Target) => T): Record<Target, T> {
  return {
    readiness: build("readiness"),
    acceptance: build("acceptance"),
    cancellation: build("cancellation"),
    meeting: build("meeting"),
  };
}

function inputs(
  structured: number[],
  text: string,
  target: Target,
  score: LanguageScorer,
): Inputs {
  const language = score(text, target);
  if (
    language.length !== providers.length ||
    Array.from(language).some((x) => !Number.isFinite(x) || x < 0 || x > 1)
  )
    throw new Error("INVALID_LANGUAGE_SCORES");
  return { structured, language };
}
export function readinessInput(
  signal: Signal,
  note: string,
  score = languageScores,
) {
  return inputs([Number(signal.constrained)], note, "readiness", score);
}
export function offerInputs(
  e: CurrentEvidence,
  a: number,
  b: number,
  score = languageScores,
) {
  const result = reciprocal(e.people[a], e.people[b], e.now);
  const fit = weakerFit(result);
  if (fit === null || !result.ab || !result.ba) return null;
  const x = e.signals[a],
    y = e.signals[b];
  const alignment = [fit, Math.max(result.ab.lower, result.ba.lower)];
  const schedule = [
    Number(x.constrained) + Number(y.constrained),
    Number(x.group === y.group),
  ];
  const note = e.pair(a, b);
  return {
    fit,
    acceptance: inputs(alignment, note, "acceptance", score),
    cancellation: inputs(schedule, note, "cancellation", score),
    meeting: inputs([...alignment, ...schedule], note, "meeting", score),
  };
}

function features(name: Estimator, input: Inputs) {
  return name === "stack"
    ? input.structured.concat(input.language)
    : input.structured;
}
function head(
  name: Estimator,
  train: Examples[Target],
  calibration: Examples[Target],
) {
  const index =
    name === "stack" || name === "statistical" ? -1 : providers.indexOf(name);
  const weights =
    index < 0
      ? fitLogistic(
          train.map((row) => ({
            features: features(name, row),
            label: row.label,
          })),
        )
      : null;
  const raw = (input: Inputs) =>
    weights
      ? predictLogistic(weights, features(name, input))
      : input.language[index];
  const platt = fitPlatt(
    calibration.map((row) => ({ score: raw(row), label: row.label })),
  );
  return {
    weights,
    platt,
    raw,
    calibrated: (input: Inputs) => applyPlatt(platt, raw(input)),
  };
}
export type Model = {
  name: Estimator | "selected";
  heads: Record<Target, ReturnType<typeof head>>;
};
export function fitOutcomes(train: Examples, calibration: Examples): Model[] {
  return estimators.map((name) => ({
    name,
    heads: perTarget((target) =>
      head(name, train[target], calibration[target]),
    ),
  }));
}
export type Scale = "raw" | "calibrated";
export function predictOffer(
  model: Model,
  scale: Scale,
  row: NonNullable<ReturnType<typeof offerInputs>>,
) {
  const acceptance = model.heads.acceptance[scale](row.acceptance);
  const cancellation = model.heads.cancellation[scale](row.cancellation);
  const meeting = model.heads.meeting[scale](row.meeting);
  const uncancelled = acceptance * (1 - cancellation);
  // Meeting was elicited directly per offer. Multiplying it by acceptance
  // or by survival again would count the same event twice.
  return {
    acceptance,
    cancellation,
    meeting,
    uncancelled,
    bounded: Math.min(meeting, uncancelled),
  };
}

export function multiMatching(
  s: Snapshot,
  e: CurrentEvidence,
  prior: OpportunityRecord[],
  guard: Calibrator,
  model: Model,
  {
    scale = "calibrated",
    useReadiness = true,
    protectForecast = false,
    protectAlso,
    score = languageScores,
  }: {
    scale?: Scale;
    useReadiness?: boolean;
    protectForecast?: boolean;
    protectAlso?: readonly boolean[];
    score?: LanguageScorer;
  } = {},
) {
  if (
    (protectAlso !== undefined &&
      (protectAlso.length !== s.ids.length ||
        Array.from(protectAlso).some((v) => typeof v !== "boolean"))) ||
    e.people.length !== s.ids.length ||
    e.notes.length !== s.ids.length ||
    e.signals.length !== s.ids.length ||
    new Set(e.people.map((p) => p.id)).size !== s.ids.length ||
    !Number.isSafeInteger(e.now) ||
    e.now < 0
  )
    throw new Error("INVALID_EVIDENCE");
  const readiness = e.signals.map((x, i) =>
    useReadiness
      ? model.heads.readiness[scale](readinessInput(x, e.notes[i], score))
      : 1,
  );
  const forecasts = s.edges.map(({ a, b }) => {
    const row = offerInputs(e, a, b, score);
    return {
      a,
      b,
      estimate: row && { ...predictOffer(model, scale, row), fit: row.fit },
    };
  });
  // Optional second floor. A change of partner for a one-window member
  // must preserve both the historical protection and the new forecast.
  // Leave blocked edges on the legal graph for the continuation audit.
  type Estimate = NonNullable<(typeof forecasts)[number]["estimate"]>;
  const floors = new Map<number, Estimate>();
  if (protectForecast)
    for (const { a, b, estimate } of forecasts) {
      if (estimate && s.reference.some((p) => p.a === a && p.b === b)) {
        if (e.signals[a].constrained || protectAlso?.[a])
          floors.set(a, estimate);
        if (e.signals[b].constrained || protectAlso?.[b])
          floors.set(b, estimate);
      }
    }
  const edges = forecasts.map(({ a, b, estimate }) => {
    if (!estimate) return { a, b, fit: null };
    const { uncancelled, bounded, cancellation, fit } = estimate;
    if (protectForecast)
      for (const i of [a, b]) {
        const floor = floors.get(i);
        if (
          floor &&
          (bounded < floor.bounded || cancellation > floor.cancellation)
        )
          return { a, b, fit: null };
      }
    const urgency = 1 - (readiness[a] + readiness[b]) / 2;
    const utility =
      (0.65 + 0.1 * urgency) * bounded + 0.15 * uncancelled + 0.1 * fit;
    return { a, b, fit: utility };
  });
  return optimizeProtected(
    s.waits,
    edges,
    s.capacity,
    s.deferred,
    e.signals,
    guard,
    {
      ranking: "fit",
      protectAlso,
      opportunity: opportunityCredits(prior, e.signals),
    },
  );
}
