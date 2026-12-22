import type { Calibrator } from "./calibration";
import { fitDecision, scoreDecision } from "./decision-calibration";
import laya from "./decision-pilot/raw.json";
import semif from "./decision-pilot/semif.json";

export function pilotModels(training: Calibrator) {
  const variants = [];
  for (const [provider, record] of [
    ["laya", laya],
    ["semif", semif],
  ] as const) {
    if (
      !record.synthetic ||
      record.bins.length !== 6 ||
      record.bins.some(
        ({ oneWindow, sharedGroup }, i) =>
          oneWindow !== Math.floor(i / 2) ||
          sharedGroup !== (i % 2 ? "Yes" : "No"),
      )
    )
      throw new Error("INVALID_BIN_ORDER");
    for (const { id, scores } of record.prompts) {
      variants.push({
        name: provider + id,
        raw: scores,
        fit: fitDecision(training, scores),
      });
    }
  }
  return variants;
}

export type HeldOutCounts = { offered: number; cancelled: number }[];
export function pilotScores(
  training: Calibrator,
  models: ReturnType<typeof pilotModels>,
  counts: HeldOutCounts,
) {
  const flat =
    training.bins.reduce((s, b) => s + b.cancelled, 0) /
    training.bins.reduce((s, b) => s + b.offered, 0);
  const gap = (a: number[], b: number[]) =>
    Math.max(...a.map((p, i) => Math.abs(p - b[i])));
  return {
    counts,
    empirical: scoreDecision(
      counts,
      training.bins.map((b) => b.probability),
    ),
    constant: scoreDecision(
      counts,
      training.bins.map(() => flat),
    ),
    models: models.map((m) => ({
      name: m.name,
      raw: scoreDecision(counts, m.raw),
      recalibrated: scoreDecision(counts, m.fit.probabilities),
    })),
    maxQuestionChange: [laya, semif].map((f) => ({
      model: f.model,
      absolute: gap(f.prompts[0].scores, f.prompts[1].scores),
    })),
    semifOrderChecks: semif.prompts.map((p) => ({
      id: p.id,
      absolute: gap(p.scores, p.reversed.scores),
      reversed: scoreDecision(counts, p.reversed.scores),
    })),
  };
}
