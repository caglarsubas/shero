import type { predictor } from "./downstream-model";

type Forecast = ReturnType<ReturnType<typeof predictor>>;
export const guardRules = [
  "firstOnly",
  "random",
  "benefitOnly",
  "lossOnly",
  "lateOnly",
  "downstream",
  "cautious",
  "allowSecond",
] as const;
export type GuardRule = (typeof guardRules)[number];

// This is a policy preference, not a probability or expected number of
// people. A high risk on either outcome can block a shift, even when its
// benefit is high. A small offset limits sensitivity near zero benefit.
function scores(p: Forecast) {
  if (!p) throw new Error("INVALID_FORECAST");
  for (const x of [p.lostMeeting, p.lostOffer, p.gainedMeeting])
    if (!Number.isFinite(x) || x < 0 || x > 1)
      throw new Error("INVALID_FORECAST");
  const loss = Math.max(p.lostMeeting, p.lostOffer / 2);
  return {
    loss,
    ratio: loss / (0.02 + p.gainedMeeting),
    benefit: p.gainedMeeting,
  };
}

function kth(values: number[], rank: number) {
  return [...values].sort((a, b) => a - b)[rank - 1];
}

// Only scores, never outcomes, determine cutoffs on an independent set of
// eligible first openings. Include ties to avoid ordering by member ID.
export function limits(selection: Forecast[]) {
  if (!Array.isArray(selection) || !selection.length)
    throw new Error("EMPTY_SELECTION");
  const rows = Array.from(selection, scores);
  const losses = rows.map((x) => x.loss);
  const rank = (q: number) => Math.ceil(q * rows.length);
  function gate(retain: number, ceiling: number) {
    const maxLoss = kth(losses, rank(ceiling));
    const eligible = rows.filter((x) => x.loss <= maxLoss);
    return {
      maxLoss,
      maxRatio: kth(
        eligible.map((x) => x.ratio),
        rank(retain),
      ),
    };
  }
  const fraction = 0.65;
  return {
    fraction,
    benefitMin: -kth(
      rows.map((x) => -x.benefit),
      rank(fraction),
    ),
    lossMax: kth(losses, rank(fraction)),
    downstream: gate(fraction, 0.8),
    cautious: gate(0.4, 0.6),
  };
}
type Limits = ReturnType<typeof limits>;

// One instance per pool. Calls happen only at an otherwise approved
// extension. Deferral keeps the original notice and expiry rules intact.
export function downstreamGate(
  rule: GuardRule,
  cut: Limits,
  predict: (features: number[]) => Forecast,
  random: () => number,
) {
  if (!guardRules.includes(rule)) throw new Error("INVALID_RULE");
  const valid = (x: number, max = 1) =>
    Number.isFinite(x) && x >= 0 && x <= max;
  if (
    !valid(cut?.benefitMin) ||
    !valid(cut.lossMax) ||
    !valid(cut.fraction) ||
    [cut.downstream, cut.cautious].some(
      (c) => !valid(c?.maxLoss) || !valid(c.maxRatio, 50),
    )
  )
    throw new Error("INVALID_LIMITS");
  const bounds = structuredClone(cut);
  let last = -1,
    spent = 0;
  const tally = {
    seen: 0,
    limit: 0,
    loss: 0,
    ratio: 0,
    control: 0,
    released: 0,
  };
  function classify(
    features: number[],
    week: number,
  ): Exclude<keyof typeof tally, "seen"> {
    if (spent >= (rule === "allowSecond" ? 2 : 1)) return "limit";
    if (rule === "firstOnly") return "released";
    if (rule === "lateOnly") return week >= 5 ? "released" : "control";
    if (rule === "random") {
      const draw = random();
      if (!valid(draw) || draw === 1) throw new Error("INVALID_DRAW");
      return draw < bounds.fraction ? "released" : "control";
    }
    const x = scores(predict(features));
    if (rule === "benefitOnly")
      return x.benefit >= bounds.benefitMin ? "released" : "control";
    if (rule === "lossOnly")
      return x.loss <= bounds.lossMax ? "released" : "control";
    const { maxLoss, maxRatio } =
      rule === "cautious" ? bounds.cautious : bounds.downstream;
    if (x.loss > maxLoss) return "loss";
    return x.ratio > maxRatio ? "ratio" : "released";
  }
  function decide(features: number[], week: number) {
    if (!Number.isInteger(week) || week <= last || week > 7)
      throw new Error("INVALID_WEEK");
    const reason = classify(features, week);
    last = week;
    tally.seen++;
    tally[reason]++;
    if (reason === "released") spent++;
    return reason === "released";
  }
  return { decide, tally };
}
