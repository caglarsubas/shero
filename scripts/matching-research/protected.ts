// Offline Experiment 6. Only current schedule signals and a frozen model
// enter the allocator. No labels, future calendars or estimated eligibility.
import { riskBin, validateCalibrator, type Calibrator } from "./calibration";
import type { Snapshot } from "./dynamic";
import { priorSurvival, type Forecast } from "./forecast";
import type { AccessGuard, FitEdge } from "./hybrid";
import type { Member } from "./preferences";
import { optimizeUncertain, uncertaintyMatching } from "./uncertainty";
import type { Signal } from "./uncertainty-fixtures";

export type ProtectedOptions = {
  access?: AccessGuard["mode"] | "none";
  // Fit alone removes risk weighting but keeps calibrated access floors.
  ranking?: "calibrated" | "prior" | "fit";
};
type SelectionOptions = ProtectedOptions & {
  // Extend access floors without changing the actual schedule features.
  protectAlso?: readonly boolean[];
  opportunity?: readonly number[];
  // Optional frozen P(cancel) per bin. For ranking only. The access floor
  // stays on the historical offer model, regardless of this challenger.
  rankingCancellation?: readonly number[];
};

function inputs(
  n: number,
  signals: readonly Signal[],
  model: Calibrator,
  {
    access = "individual",
    ranking = "calibrated",
    opportunity,
    protectAlso,
    rankingCancellation,
  }: SelectionOptions,
) {
  if (!Array.isArray(signals) || signals.length !== n)
    throw new Error("INVALID_SIGNALS");
  if (
    (protectAlso !== undefined &&
      (access !== "individual" ||
        !Array.isArray(protectAlso) ||
        protectAlso.length !== n ||
        Array.from(protectAlso).some((v) => typeof v !== "boolean"))) ||
    !["individual", "group", "people", "none"].includes(access) ||
    !["calibrated", "prior", "fit"].includes(ranking)
  )
    throw new Error("INVALID_OPTIONS");
  validateCalibrator(model);
  for (const s of signals) riskBin(s, s);
  const survival = signals.map((a, i) =>
    signals.map((b, j) => {
      if (i === j) return 0;
      return ranking === "prior"
        ? priorSurvival(a, b)
        : 1 - model.bins[riskBin(a, b)].probability;
    }),
  );
  const accessGuard: AccessGuard | undefined =
    access === "none"
      ? undefined
      : {
          mode: access,
          constrained: signals.map(
            (s, i) => s.constrained || !!protectAlso?.[i],
          ),
          survival,
        };
  const options = {
    objective: ranking === "fit" ? ("fit" as const) : ("balanced" as const),
    withdrawalLimit: 2,
    minContinuationShare: 0,
    accessGuard,
    opportunity,
  };
  const prediction: Forecast = { survival, continuations: [] };
  if (rankingCancellation !== undefined) {
    if (
      ranking !== "calibrated" ||
      !Array.isArray(rankingCancellation) ||
      rankingCancellation.length !== 6 ||
      Array.from(rankingCancellation).some(
        (p) => !Number.isFinite(p) || p < 0 || p > 1,
      )
    )
      throw new Error("INVALID_RANKING_PROBABILITIES");
    prediction.survival = signals.map((a, i) =>
      signals.map((b, j) =>
        i === j ? 0 : 1 - rankingCancellation[riskBin(a, b)],
      ),
    );
  }
  return [prediction, options] as const;
}

export function protectedMatching(
  snapshot: Snapshot,
  members: Member[],
  now: number,
  signals: readonly Signal[],
  model: Calibrator,
  options: SelectionOptions = {},
) {
  return uncertaintyMatching(
    snapshot,
    members,
    now,
    ...inputs(members.length, signals, model, options),
  );
}

// For a caller that has already screened the legal edges and reciprocal fit.
export function optimizeProtected(
  waits: number[],
  edges: FitEdge[],
  capacity: number,
  deferred: readonly number[],
  signals: readonly Signal[],
  model: Calibrator,
  options: SelectionOptions = {},
) {
  return optimizeUncertain(
    waits,
    edges,
    capacity,
    deferred,
    ...inputs(waits.length, signals, model, options),
  );
}
