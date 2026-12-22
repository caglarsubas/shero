import { targets, type Target } from "./multi-language";
import {
  estimators,
  perTarget,
  type Examples,
  type Model,
} from "./multi-outcome";

type Rows = Examples[Target];
type Head = Model["heads"][Target];

function finiteValues(values: number[]) {
  if (!Array.isArray(values)) return false;
  for (const x of values) if (!Number.isFinite(x)) return false;
  return true;
}

function candidates(models: Model[]) {
  if (!Array.isArray(models) || models.length !== estimators.length)
    throw new Error("INVALID_CANDIDATES");
  // Exactly one of each required name, independent of caller order.
  return estimators.map((name) => {
    const model = models.find((m) => m?.name === name);
    if (!model) throw new Error("INVALID_CANDIDATES");
    for (const t of targets) {
      const h = model.heads?.[t];
      if (
        !h ||
        typeof h.raw !== "function" ||
        typeof h.calibrated !== "function" ||
        !Number.isFinite(h.platt?.slope) ||
        h.platt.slope < 0 ||
        !Number.isFinite(h.platt.intercept) ||
        (h.weights !== null && (!finiteValues(h.weights) || !h.weights.length))
      )
        throw new Error("INVALID_HEAD");
    }
    return { name, heads: model.heads };
  });
}

function counts(rows: Rows) {
  if (!Array.isArray(rows)) throw new Error("INVALID_VALIDATION");
  let positive = 0;
  for (const row of rows) {
    if (
      typeof row?.label !== "boolean" ||
      !finiteValues(row.structured) ||
      !finiteValues(row.language) ||
      row.language.some((p) => p < 0 || p > 1)
    )
      throw new Error("INVALID_VALIDATION");
    positive += Number(row.label);
  }
  return { count: rows.length, positive, negative: rows.length - positive };
}

function brier(head: Head, rows: Rows) {
  if (!rows.length) return null;
  let loss = 0;
  for (const { structured, language, label } of rows) {
    const p = head.calibrated({ structured, language });
    if (!Number.isFinite(p) || p < 0 || p > 1)
      throw new Error("INVALID_PREDICTION");
    loss += (p - Number(label)) ** 2;
  }
  return loss / rows.length;
}

// Choose one already-calibrated head per outcome. A large regime cannot
// overwhelm the other, and the selection step never refits any parameters.
export function selectOutcomes(
  models: Model[],
  validation: { normal: Examples; stress: Examples },
) {
  const ordered = candidates(models);
  const selected = perTarget((t) => {
    const normal = validation?.normal?.[t],
      stress = validation?.stress?.[t];
    const support = { normal: counts(normal), stress: counts(stress) };
    const fallback = Object.values(support).some(
      (s) => s.count < 50 || s.positive < 5 || s.negative < 5,
    );
    const risks = ordered.map(({ name, heads }) => {
      const a = brier(heads[t], normal),
        b = brier(heads[t], stress);
      return {
        name,
        normal: a,
        stress: b,
        mean: a === null || b === null ? null : (a + b) / 2,
      };
    });
    // Statistical is first. Strict improvement preserves the fixed tie order.
    let best = 0;
    if (!fallback)
      for (const [i, risk] of risks.entries())
        if ((risk.mean ?? Infinity) < (risks[best].mean ?? Infinity)) best = i;
    return {
      head: ordered[best].heads[t],
      decision: {
        winner: ordered[best].name,
        fallback,
        counts: support,
        risks,
      },
    };
  });
  const model: Model = {
    name: "selected",
    heads: perTarget((t) => selected[t].head),
  };
  return { model, decisions: perTarget((t) => selected[t].decision) };
}
