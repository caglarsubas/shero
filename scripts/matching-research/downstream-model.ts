import {
  applyPlatt,
  fitLogistic,
  fitPlatt,
  metrics,
  predictLogistic,
} from "./multi-statistics";

// Each label means at least one later arrival experienced this change under
// one additional review versus none. Gains and losses can occur together.
export type ShiftExample = {
  features: number[];
  lostMeeting: boolean;
  lostOffer: boolean;
  gainedMeeting: boolean;
};
type Target = Exclude<keyof ShiftExample, "features">;

function byTarget<T>(build: (target: Target) => T): Record<Target, T> {
  return {
    lostMeeting: build("lostMeeting"),
    lostOffer: build("lostOffer"),
    gainedMeeting: build("gainedMeeting"),
  };
}

const penalty = 4;
const minimumPerClass = 5;

function validate(rows: ShiftExample[], width: number) {
  if (!Array.isArray(rows)) throw new Error("INVALID_SAMPLE");
  for (const row of rows) {
    if (!Array.isArray(row?.features) || row.features.length !== width)
      throw new Error("INVALID_VECTOR");
    for (const value of row.features)
      if (!Number.isFinite(value)) throw new Error("INVALID_VECTOR");
    if (
      typeof row.lostMeeting !== "boolean" ||
      typeof row.lostOffer !== "boolean" ||
      typeof row.gainedMeeting !== "boolean"
    )
      throw new Error("INVALID_LABEL");
  }
}

function fitHead(
  target: Target,
  training: ShiftExample[],
  calibration: ShiftExample[],
) {
  const observations = (rows: ShiftExample[]) =>
    rows.map((row) => ({ features: row.features, label: row[target] }));
  const train = observations(training);
  const calibrate = observations(calibration);
  const trainingPositive = train.filter((row) => row.label).length;
  const calibrationPositive = calibrate.filter((row) => row.label).length;
  const sparse = (positive: number, count: number) =>
    Math.min(positive, count - positive) < minimumPerClass;
  const fallback = sparse(trainingPositive, train.length)
    ? "sparseTraining"
    : sparse(calibrationPositive, calibrate.length)
      ? "sparseCalibration"
      : null;

  // A half-count in each class keeps an almost unseen outcome possible.
  // Sparse calibration leaves a supported training model unchanged.
  const coefficients =
    fallback === "sparseTraining"
      ? [
          Math.log(
            (trainingPositive + 0.5) / (train.length - trainingPositive + 0.5),
          ),
          ...train[0].features.map(() => 0),
        ]
      : fitLogistic(train, penalty);
  const platt = fallback
    ? null
    : fitPlatt(
        calibrate.map(({ features, label }) => ({
          score: predictLogistic(coefficients, features),
          label,
        })),
      );
  return {
    trainingPositive,
    trainingRate: trainingPositive / train.length,
    calibrationPositive,
    calibrationRate: calibrate.length
      ? calibrationPositive / calibrate.length
      : null,
    fallback,
    coefficients,
    platt,
  };
}

function estimate(head: ReturnType<typeof fitHead>, features: number[]) {
  const raw = predictLogistic(head.coefficients, features);
  return { raw, calibrated: head.platt ? applyPlatt(head.platt, raw) : raw };
}

// The caller supplies disjoint pools and features on comparable scales.
// No label or pool reference enters the decision-time API.
export function fitDownstream(
  training: ShiftExample[],
  calibration: ShiftExample[],
) {
  if (!Array.isArray(training) || !training.length)
    throw new Error("EMPTY_SAMPLE");
  const featureCount = training[0]?.features?.length;
  validate(training, featureCount);
  validate(calibration, featureCount);
  const heads = byTarget((target) => fitHead(target, training, calibration));
  return {
    summary: {
      trainingCount: training.length,
      calibrationCount: calibration.length,
      featureCount,
      penalty,
      minimumPerClass,
      heads,
    },
    predict: predictor(heads),
  };
}

export function downstreamScores(
  fit: ReturnType<typeof fitDownstream>,
  evaluation: ShiftExample[],
) {
  validate(evaluation, fit.summary.featureCount);
  return byTarget((target) => {
    const head = fit.summary.heads[target];
    const rows = evaluation.map((row) => ({
      label: row[target],
      base: head.trainingRate,
      ...estimate(head, row.features),
    }));
    const score = (key: "base" | "raw" | "calibrated") =>
      metrics(rows.map((row) => ({ score: row[key], label: row.label })));
    return {
      base: score("base"),
      raw: score("raw"),
      calibrated: score("calibrated"),
    };
  });
}

export function predictor(heads: Record<Target, ReturnType<typeof fitHead>>) {
  return (features: number[]) =>
    byTarget((target) => estimate(heads[target], features).calibrated);
}
