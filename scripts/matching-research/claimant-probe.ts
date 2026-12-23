import assert from "node:assert/strict";
import type { configuration } from "./arrival-panels";
import { controlled, type Switch, type PartnerGuard } from "./claimant-control";
import { served, type Model } from "./claimant-model";
import { delay, original } from "./claimant-sample";
import type { streamTeam, StreamDesign } from "./continuous-trial";
import { replayPolicy } from "./standby-panels";
type Team = ReturnType<typeof streamTeam>;
type Decision = ReturnType<typeof replayPolicy>["decision"];
export function emptyPairs() {
  return {
    replays: 0,
    nowBefore: 0,
    nowAfter: 0,
    nowGained: 0,
    nowLost: 0,
    nextBefore: 0,
    nextAfter: 0,
    nextGained: 0,
    nextLost: 0,
    fourBefore: 0,
    fourAfter: 0,
    fourGained: 0,
    fourLost: 0,
    endBefore: 0,
    endAfter: 0,
    endGained: 0,
    endLost: 0,
    claimantMetGained: 0,
    claimantMetLost: 0,
    priorMetGained: 0,
    priorMetLost: 0,
    newMetGained: 0,
    newMetLost: 0,
    claimantOfferGained: 0,
    claimantOfferLost: 0,
    priorOfferGained: 0,
    priorOfferLost: 0,
    newOfferGained: 0,
    newOfferLost: 0,
    probeLaterOfferGained: 0,
    probeLaterOfferLost: 0,
    probeLimitedOfferGained: 0,
    probeLimitedOfferLost: 0,
    futureGained: 0,
    futureLost: 0,
    minutesChange: 0,
  };
}
export function compareSwitch(
  change: Switch,
  reference: Decision,
  actual: Decision,
) {
  const { week, pool, id, opened, old, next } = change;
  const a = reference.rows[pool].trial,
    b = actual.rows[pool].trial;
  const row = original(b.rows, id, opened);
  const before = delay(original(a.rows, id, opened, row.reason), week),
    after = delay(row, week);
  const opening = (r: Decision) =>
    r.weeks[week].tickets.map((t) => [
      t.pool,
      t.id,
      t.opened,
      t.pool === pool ? -1 : t.partner,
      t.reserve,
    ]);
  assert.deepEqual(opening(reference), opening(actual));
  const ticket = (r: Decision, partner: number) => {
    const t = r.weeks[week].tickets.find((t) => t.pool === pool);
    assert(
      t &&
        t.id === id &&
        t.opened === opened &&
        t.partner === partner &&
        t.sent !== undefined,
    );
    return t.sent;
  };
  assert.equal(ticket(actual, next), ticket(reference, old));
  return { before, after };
}

export function paired(
  team: Team,
  d: StreamDesign,
  config: ReturnType<typeof configuration>,
  model: Model,
  arm: "joint" | "claimant" | "comparable",
  actual: Decision,
  changes: Switch[],
  extra?: {
    pace?: boolean;
    guard: () => PartnerGuard;
    outcome: (
      change: Switch,
      before: number | null,
      after: number | null,
    ) => void;
  },
) {
  const out = emptyPairs();
  for (const change of changes) {
    // Each branch starts from scratch on the same tape. The guard checks
    // that the same original request reaches this exact decision.
    const controls = controlled(arm, model, change, extra?.guard());
    const { decision: reference } = replayPolicy(
      team,
      d,
      "guarded",
      extra?.pace ?? true,
      config,
      "joint",
      controls,
    );
    controls.checkReplay();
    const delays = compareSwitch(change, reference, actual);
    extra?.outcome(change, delays.before, delays.after);
    recordPair(out, team, change, reference, actual, delays);
  }
  return out;
}

export function recordPair(
  out: ReturnType<typeof emptyPairs>,
  team: Team,
  change: Switch,
  reference: Decision,
  actual: Decision,
  { before, after }: ReturnType<typeof compareSwitch>,
) {
  const { week, pool, id, old, next } = change;
  const a = reference.rows[pool].trial,
    b = actual.rows[pool].trial;

  out.replays++;
  out.minutesChange += actual.desk.minutes - reference.desk.minutes;
  for (const k of ["now", "next", "four", "end"] as const) {
    const prior = served(before, k),
      chosen = served(after, k);
    out[`${k}Before`] += +prior;
    out[`${k}After`] += +chosen;
    out[`${k}Gained`] += +(!prior && chosen);
    out[`${k}Lost`] += +(prior && !chosen);
  }
  const { context, tape } = team[pool].world.pool.w;
  for (const [role, person] of [
    ["claimant", id],
    ["prior", old],
    ["new", next],
  ] as const) {
    const start = tape.arrival[person];
    const by28 = (t: number) => t >= start && t < start + 4;
    const ah = a.run.history,
      bh = b.run.history;
    const m = by28(ah.completed[person]),
      n = by28(bh.completed[person]);
    out[`${role}MetGained`] += +(!m && n);
    out[`${role}MetLost`] += +(m && !n);
    const h = by28(ah.first[person]),
      j = by28(bh.first[person]);
    out[`${role}OfferGained`] += +(!h && j);
    out[`${role}OfferLost`] += +(h && !j);
    if (start > 0) {
      out.probeLaterOfferGained += +(!h && j);
      out.probeLaterOfferLost += +(h && !j);
    }
    if (context[person].constrained) {
      out.probeLimitedOfferGained += +(!h && j);
      out.probeLimitedOfferLost += +(h && !j);
    }
    // A meeting already completed on either path satisfies this check.
    // Otherwise inspect opportunities strictly after the intervention.
    function opportunity(history: typeof ah) {
      return (
        (history.completed[person] >= 0 && history.completed[person] <= week) ||
        history.rounds
          .slice(week + 1, week + 4)
          .some((r) => r.selected.some((p) => p.a === person || p.b === person))
      );
    }
    const x = opportunity(ah),
      y = opportunity(bh);
    out.futureGained += +(!x && y);
    out.futureLost += +(x && !y);
  }
}
