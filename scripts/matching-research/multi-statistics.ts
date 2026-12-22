export type Observation = { features: number[]; label: boolean };
type Scored = { score: number; label: boolean };
type Platt = { slope: number; intercept: number };
type Group = { x: number[]; count: number; positive: number };

const clip = (p: number) => Math.max(1e-12, Math.min(1 - 1e-12, p));
const logit = (p: number) => Math.log(clip(p)) - Math.log(clip(1 - p));
function sigmoid(z: number) {
  const t = Math.exp(-Math.abs(z));
  return z < 0 ? t / (1 + t) : 1 / (1 + t);
}

function checkScore(p: number) {
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new Error("INVALID_SCORE");
}

function checkRows(rows: readonly { label: boolean }[]) {
  if (!Array.isArray(rows) || !rows.length) throw new Error("EMPTY_SAMPLE");
  let positive = 0;
  for (const row of rows) {
    if (typeof row?.label !== "boolean") throw new Error("INVALID_LABEL");
    positive += Number(row.label);
  }
  return positive;
}

function vector(xs: readonly number[], size?: number) {
  if (!Array.isArray(xs) || (size !== undefined && xs.length !== size))
    throw new Error("INVALID_VECTOR");
  for (const x of xs)
    if (!Number.isFinite(x)) throw new Error("INVALID_VECTOR");
}

function dot(a: number[], b: number[]) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

// The grouped binomial loss uses an unpenalized intercept. Evaluate the
// softplus tail directly even for strongly separated observations.
function loss(groups: Group[], beta: number[], penalty: number) {
  let total = 0;
  for (let i = 1; i < beta.length; i++) total += (penalty / 2) * beta[i] ** 2;
  for (const { x, count, positive } of groups) {
    const z = dot(x, beta);
    total +=
      count * Math.log1p(Math.exp(-Math.abs(z))) +
      (z > 0 ? count - positive : -positive) * z;
  }
  return total;
}

// Solve H step = gradient using the lower triangle of the positive definite
// Hessian. Only the working arrays are overwritten.
function solve(h: number[][], step: number[]) {
  for (let i = 0; i < h.length; i++) {
    for (let j = 0; j <= i; j++) {
      let v = h[i][j];
      for (let k = 0; k < j; k++) v -= h[i][k] * h[j][k];
      if (i === j) {
        if (!(v > 0) || !Number.isFinite(v)) throw new Error("UNSTABLE_FIT");
        h[i][i] = Math.sqrt(v);
      } else {
        h[i][j] = v / h[j][j];
        step[i] -= h[i][j] * step[j];
      }
    }
    step[i] /= h[i][i];
  }
  for (let i = h.length - 1; i >= 0; i--) {
    for (let j = i + 1; j < h.length; j++) step[i] -= h[j][i] * step[j];
    step[i] /= h[i][i];
  }
}

// Return the intercept followed by the weights in the original feature order.
// Repeated vectors contribute their full multiplicity and both outcome counts.
export function fitLogistic(
  rows: readonly Observation[],
  penalty = 1,
): number[] {
  if (!Number.isFinite(penalty) || penalty <= 0)
    throw new Error("INVALID_PENALTY");
  const positive = checkRows(rows);
  const d = rows[0].features?.length;
  const grouped = new Map<string, Group>();
  for (const { features, label } of rows) {
    vector(features, d);
    const key = features.join(",");
    let group = grouped.get(key);
    if (!group) {
      group = { x: [1, ...features], count: 0, positive: 0 };
      grouped.set(key, group);
    }
    group.count++;
    group.positive += Number(label);
  }
  const groups = [...grouped.values()];
  let beta = Array<number>(d + 1).fill(0);
  if (!positive || positive === rows.length) {
    // No finite intercept MLE. The sigmoid saturates exactly at +/-750.
    beta[0] = positive ? 750 : -750;
    return beta;
  }
  beta[0] = Math.log(positive / (rows.length - positive));
  let value = loss(groups, beta, penalty);
  for (let iteration = 0; iteration < 80; iteration++) {
    const step = Array<number>(d + 1).fill(0);
    const h = beta.map(() => Array<number>(d + 1).fill(0));
    for (const { x, count, positive: k } of groups) {
      const z = dot(x, beta);
      const p = sigmoid(z),
        q = sigmoid(-z);
      const residual = (count - k) * p - k * q;
      const weight = count * p * q;
      for (let i = 0; i <= d; i++) {
        step[i] += x[i] * residual;
        for (let j = 0; j <= i; j++) h[i][j] += weight * x[i] * x[j];
      }
    }
    for (let i = 1; i <= d; i++) {
      step[i] += penalty * beta[i];
      h[i][i] += penalty;
    }
    solve(h, step);
    if (step.every((v) => Math.abs(v) < 1e-10)) return beta;
    // Backtrack when a full Newton step overshoots on a rare class.
    let scale = 1;
    for (;;) {
      const next = beta.map((v, i) => v - scale * step[i]);
      const cost = loss(groups, next, penalty);
      if (Number.isFinite(cost) && cost <= value + 1e-12 * Math.max(1, value)) {
        beta = next;
        value = cost;
        break;
      }
      scale /= 2;
      if (scale < 1e-12) throw new Error("UNSTABLE_FIT");
    }
  }
  throw new Error("FIT_DID_NOT_CONVERGE");
}

export function predictLogistic(
  coefficients: readonly number[],
  features: readonly number[],
): number {
  vector(features);
  vector(coefficients, features.length + 1);
  let z = coefficients[0];
  for (let i = 0; i < features.length; i++)
    z += features[i] * coefficients[i + 1];
  if (Number.isNaN(z)) throw new Error("INVALID_PREDICTION");
  return sigmoid(z);
}

export function applyPlatt(fit: Platt, score: number) {
  if (
    !fit ||
    !Number.isFinite(fit.slope) ||
    fit.slope < 0 ||
    !Number.isFinite(fit.intercept)
  )
    throw new Error("INVALID_PLATT");
  checkScore(score);
  return sigmoid(fit.slope * logit(score) + fit.intercept);
}

// Same monotone Platt model as the six-stratum experiment. Group repeated
// logits without assuming either the number or the order of distinct scores.
export function fitPlatt(rows: readonly Scored[]): Platt {
  const positive = checkRows(rows);
  const grouped = new Map<number, { count: number; positive: number }>();
  let min = Infinity,
    max = -Infinity,
    highestNegative = -Infinity;
  for (const { score, label } of rows) {
    checkScore(score);
    const x = logit(score);
    const group = grouped.get(x) ?? { count: 0, positive: 0 };
    group.count++;
    group.positive += Number(label);
    grouped.set(x, group);
    min = Math.min(min, x);
    max = Math.max(max, x);
    if (!label) highestNegative = Math.max(highestNegative, x);
  }
  if (!positive || positive === rows.length)
    return { slope: 0, intercept: positive ? 750 : -750 };
  const base = Math.log(positive / (rows.length - positive));
  const groups = Array.from(grouped, ([x, g]) => ({ x, ...g }));
  const association = groups.reduce(
    (sum, g) =>
      sum + (g.x - min) * (g.positive * rows.length - g.count * positive),
    0,
  );
  if (association <= 0) return { slope: 0, intercept: base };

  // Profile the intercept at each slope. A safeguarded Newton step usually
  // matches the observed event rate in a few passes through the unique scores.
  function profile(slope: number) {
    let lo = base - slope * max,
      hi = base - slope * min;
    let intercept = (lo + hi) / 2;
    for (let i = 0; i < 75; i++) {
      let gradient = 0,
        derivative = 0,
        curvature = 0;
      for (const { x, count, positive: k } of groups) {
        const z = slope * x + intercept;
        const p = sigmoid(z),
          q = sigmoid(-z);
        const residual = (count - k) * p - k * q;
        gradient += residual;
        // At the fitted intercept the residuals sum to zero. Centering at
        // the highest negative keeps the derivative nonpositive even with
        // separation and a tied mixed-label score at the boundary.
        derivative += (x - highestNegative) * residual;
        curvature += count * p * q;
      }
      const delta = gradient / curvature;
      if (gradient === 0 || Math.abs(delta) < 1e-13 || hi - lo < 1e-12)
        return { slope, intercept, derivative };
      if (gradient < 0) lo = intercept;
      else hi = intercept;
      const next = intercept - delta;
      intercept = i < 12 && next > lo && next < hi ? next : (lo + hi) / 2;
    }
    throw new Error("FIT_DID_NOT_CONVERGE");
  }
  let lo = 0,
    hi = 20;
  const bound = profile(hi);
  if (bound.derivative <= 0) return { slope: hi, intercept: bound.intercept };
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (profile(mid).derivative < 0) lo = mid;
    else hi = mid;
  }
  const { slope, intercept } = profile((lo + hi) / 2);
  return { slope, intercept };
}

export function metrics(rows: readonly Scored[]) {
  const positive = checkRows(rows);
  const gaps = Array<number>(10).fill(0);
  let predicted = 0,
    brier = 0,
    logLoss = 0;
  for (const { score, label } of rows) {
    checkScore(score);
    const residual = score - Number(label);
    predicted += score;
    brier += residual ** 2;
    logLoss -= Math.log(clip(label ? score : 1 - score));
    // Ten fixed-width bins, with probability one included in the last bin.
    gaps[Math.min(9, Math.floor(10 * score))] += residual;
  }
  const mean = (v: number) => Number((v / rows.length).toFixed(6));
  return {
    count: rows.length,
    positive,
    predicted: mean(predicted),
    observed: mean(positive),
    brier: mean(brier),
    logLoss: mean(logLoss),
    calibrationGap: mean(gaps.reduce((sum, v) => sum + Math.abs(v), 0)),
  };
}
