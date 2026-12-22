import type { predictor } from "./downstream-model";

export const budgetRules = [
  "repeatLoss",
  "sharedOnly",
  "adaptiveOnce",
  "adaptiveBudget",
  "cautiousBudget",
  "higherBudget",
] as const;
export type BudgetRule = (typeof budgetRules)[number];
export const followUpRules = ["anchoredBudget", "reservedBudget"] as const;
type FollowUp = (typeof followUpRules)[number];
type Forecast = ReturnType<ReturnType<typeof predictor>>;
type Recipient = {
  id: number;
  arrival: number;
  offered: boolean;
  oneWindow: boolean;
};
export type Opening = {
  week: number;
  risk: Forecast;
  recipients: [Recipient, Recipient];
  affected: number[];
};

// Scores are charges for separate events. They are never added to each
// other or treated as calibrated probabilities for a sequence of shifts.
export const budgetLimits = {
  meeting: 0.085,
  offer: 0.15,
  adaptiveBudget: 0.075,
  cautiousBudget: 0.065,
  higherBudget: 0.085,
} as const;
const probability = (x: number) => Number.isFinite(x) && x >= 0 && x <= 1;
const validId = (n: number) => Number.isSafeInteger(n) && n >= 0;
function validate(o: Opening, last: number) {
  if (!Number.isInteger(o?.week) || o.week <= last || o.week > 7)
    throw new Error("INVALID_WEEK");
  if (
    ![o.risk?.lostMeeting, o.risk?.lostOffer, o.risk?.gainedMeeting].every(
      probability,
    )
  )
    throw new Error("INVALID_FORECAST");
  if (
    !Array.isArray(o.recipients) ||
    o.recipients.length !== 2 ||
    !Array.isArray(o.affected) ||
    Array.from(o.recipients).some(
      (p) =>
        !validId(p?.id) ||
        !validId(p.arrival) ||
        p.arrival > o.week ||
        typeof p.offered !== "boolean" ||
        typeof p.oneWindow !== "boolean",
    ) ||
    !Array.from(o.affected).every(validId) ||
    new Set([...o.affected, ...o.recipients.map((p) => p.id)]).size !==
      2 + o.affected.length
  )
    throw new Error("INVALID_OPENING");
}

export function reviewBudget(rule: BudgetRule | FollowUp, lossMax: number) {
  const anchored = rule === "anchoredBudget" || rule === "reservedBudget";
  if ((!anchored && !budgetRules.includes(rule)) || !probability(lossMax))
    throw new Error("INVALID_BUDGET");
  const caps =
    rule === "reservedBudget"
      ? { meeting: lossMax, offer: 2 * lossMax }
      : budgetLimits;
  if (
    anchored &&
    (lossMax > budgetLimits.meeting || 2 * lossMax > budgetLimits.offer)
  )
    throw new Error("INVALID_BUDGET");
  const waiting = new Set<number>();
  const exposed = new Set<number>();
  let last = -1,
    released = 0,
    meeting = 0,
    offer = 0,
    deferred = false;
  const tally = {
    seen: 0,
    first: 0,
    second: 0,
    afterDeferral: 0,
    returning: 0,
    secondUnserved: 0,
    secondReturning: 0,
    secondConstrained: 0,
    limit: 0,
    noTarget: 0,
    reserve: 0,
    cumulative: 0,
    threshold: 0,
  };
  let exceptions = 0;
  const repeat = rule === "repeatLoss";

  const scale =
    rule === "higherBudget" || rule === "cautiousBudget"
      ? budgetLimits[rule]
      : budgetLimits.adaptiveBudget;
  // A named, due recovery can use the remaining pool allowance on an
  // isolated opening. It cannot increase the total or create a new slot.
  function decide(o: Opening, due?: number) {
    validate(o, last);

    const { risk, recipients, week, affected } = o;
    const inside = (p: Recipient) => week - p.arrival < 4;
    const eligible = recipients.filter((p) => p.arrival > 0 && inside(p));
    if (
      due !== undefined &&
      (rule !== "adaptiveBudget" ||
        affected.length ||
        !eligible.some((p) => p.id === due))
    )
      throw new Error("INVALID_REDEMPTION");
    last = o.week;
    tally.seen++;
    const returning = eligible.some(
      (p) => waiting.has(p.id) || exposed.has(p.id),
    );
    const constrained = eligible.some((p) => p.oneWindow);
    const unserved = eligible.some((p) => !p.offered);
    const second = released > 0;
    // Keep the previous loss-only timing through the first approval.
    // Only an independent second staffing credit can diverge.
    const adaptive = anchored ? second : !repeat && rule !== "sharedOnly";
    function decline(
      reason: "limit" | "noTarget" | "reserve" | "threshold" | "cumulative",
    ) {
      tally[reason]++;
      for (const p of eligible) waiting.add(p.id);
      deferred = true;
      return false;
    }
    if (released >= (rule === "adaptiveOnce" ? 1 : 2)) return decline("limit");
    if (adaptive && !eligible.length) return decline("noTarget");
    // A follow-up needs a concrete unmet need. Never remove another
    // waiting person's current option to spend the second credit.
    if (
      adaptive &&
      second &&
      (affected.length ||
        !(unserved || returning || constrained || due !== undefined))
    )
      return decline("reserve");

    // Reserve more early in intake, when a neighbor would lose an edge,
    // or when one endpoint is past its own deadline. Protected returns
    // and single-window members get first use of the available headroom.
    const adjusted = adaptive
      ? scale *
        Math.min(1.2, 0.6 + 2 * risk.gainedMeeting) *
        (week < 4 ? 0.6 : 1) *
        (affected.length ? 0.6 : 1) *
        (recipients.every(inside) ? 1 : 0.6) *
        (constrained || returning ? 1.15 : 1)
      : lossMax;
    const allowance = anchored ? Math.min(adjusted, lossMax) : adjusted;
    if (
      due === undefined &&
      (risk.lostMeeting > allowance || risk.lostOffer > 2 * allowance)
    )
      return decline("threshold");
    // Two decimal scores can sum one floating-point step above a cap.
    const nextMeeting = meeting + risk.lostMeeting;
    const nextOffer = offer + risk.lostOffer;
    if (
      !repeat &&
      (nextMeeting > caps.meeting * (1 + Number.EPSILON) ||
        nextOffer > caps.offer * (1 + Number.EPSILON))
    )
      return decline("cumulative");

    // Only approval debits risk. A failed or cancelled introduction still
    // changed the queue, so the charge stays until this pool closes.
    meeting = repeat ? nextMeeting : Math.min(nextMeeting, caps.meeting);
    offer = repeat ? nextOffer : Math.min(nextOffer, caps.offer);
    if (
      due !== undefined &&
      (risk.lostMeeting > allowance ||
        risk.lostOffer > 2 * allowance ||
        (second && !(unserved || returning || constrained)))
    )
      exceptions++;
    released++;
    tally.afterDeferral += Number(deferred);
    tally.returning += Number(returning);
    if (second) {
      tally.second++;
      tally.secondUnserved += Number(unserved);
      tally.secondReturning += Number(returning);
      tally.secondConstrained += Number(constrained);
    } else tally.first++;
    deferred = false;
    for (const p of recipients) exposed.add(p.id);
    for (const id of affected) exposed.add(id);
    return true;
  }
  return {
    decide,
    get exceptions() {
      return exceptions;
    },
    summary: () => ({ ...tally, meeting, offer }),
  };
}
