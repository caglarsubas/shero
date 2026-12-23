import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { costs } from "./async-renewal";
import { recoveries } from "./continuous-panels";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import {
  coverage,
  methods,
  setup,
  timely,
  type Menu,
  type Plan,
  type Picked,
} from "./joint-allocation";
import { teamSize, shifts } from "./shared-types";
import { sum } from "./simulate";
import { replayPolicy, quartet } from "./standby-panels";

const normal = {
  first: 380000,
  pools: 2048,
  activeWeeks: 26,
  busy: false,
  pressure: false,
};
export const panels = {
  standard: normal,
  replication: { ...normal, first: 383000 },
  busy: { ...normal, first: 386000, pools: 1024, busy: true },
  pressure: { ...normal, first: 389000, busy: true, pressure: true },
  annual: { ...normal, first: 392000, activeWeeks: 52 },
  annualPressure: {
    ...normal,
    first: 395000,
    pools: 1024,
    activeWeeks: 52,
    busy: true,
    pressure: true,
  },
} as const;
export type Panel = keyof typeof panels;
export const primary = "joint";
export const references = quartet;
export const five = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...methods] as const;
export type Arm = (typeof arms)[number];
type Team = ReturnType<typeof streamTeam>;
type Decision = ReturnType<typeof replayPolicy>["decision"];

// An opportunity requires an affordable case, not merely a group label.
// Two different partners of a single claimant cannot be funded together.
export function opportunities(
  menus: Menu[],
  week: number,
  available: number,
  first: number,
  topOnly = false,
) {
  const choices = menus.flatMap((m) => {
    const start = setup(m),
      price = start + costs.verify;
    if (start > first || price > available) return [];
    return m.partners.slice(0, topOnly ? 1 : undefined).map((p) => ({
      pool: m.pool,
      start,
      price,
      later: [m.claim, p].some((a) => timely(a, week)),
      limited: m.claim.oneWindow || p.oneWindow,
    }));
  });
  const later = choices.filter((c) => c.later),
    limited = choices.filter((c) => c.limited);
  const both = later.some((l) =>
    limited.some(
      (m) =>
        l === m ||
        (l.pool !== m.pool &&
          l.start + m.start <= first &&
          l.price + m.price <= available),
    ),
  );
  return {
    later: !!later.length,
    limited: !!limited.length,
    both,
    conflict: !!later.length && !!limited.length && !both,
  };
}
function empty() {
  return {
    menus: 0,
    withOptions: 0,
    extraPartners: 0,
    changedOpenings: 0,
    changedFunding: 0,
    topConflicts: 0,
    resolvable: 0,
    resolved: 0,
    locked: 0,
    bothPossible: 0,
    bothBefore: 0,
    bothFunded: 0,
    laterPossible: 0,
    limitedPossible: 0,
    laterCovered: 0,
    limitedCovered: 0,
    peopleBefore: 0,
    peopleFunded: 0,
    peopleAdded: 0,
    peopleRemoved: 0,
    laterSeatsAdded: 0,
    limitedSeatsAdded: 0,
    overlapChange: 0,
    swaps: 0,
    swapsApproved: 0,
    swapsMet: 0,
    swapsRecovered: 0,
    downBand: 0,
  };
}
type Stats = ReturnType<typeof empty>;
type Groups = {
  retained: Set<number>;
  added: Set<number>;
  removed: Set<number>;
};
function changes(
  plan: Plan,
  w: number,
  available: number,
  first: number,
  c: Stats,
  g: Groups,
) {
  const { menus, before, funded } = plan;
  c.menus += menus.length;
  c.withOptions += menus.filter((m) => m.partners.length > 1).length;
  c.extraPartners += sum(menus.map((m) => m.partners.length - 1));
  const top = opportunities(menus, w, available, first, true),
    all = opportunities(menus, w, available, first);
  const old = coverage(w, menus, before),
    next = coverage(w, menus, funded);
  assert.equal(old.groups === 2, top.both);
  assert(next.groups >= old.groups);
  c.topConflicts += +top.conflict;
  c.resolvable += +(top.conflict && all.both);
  c.resolved += +(top.conflict && next.groups === 2);
  c.locked += +(all.both && next.groups < 2);
  c.bothPossible += +all.both;
  c.bothBefore += +(old.groups === 2);
  c.bothFunded += +(next.groups === 2);
  c.laterPossible += +all.later;
  c.limitedPossible += +all.limited;
  c.laterCovered += +(next.later > 0);
  c.limitedCovered += +(next.limited > 0);
  c.peopleBefore += old.ids.size;
  c.peopleFunded += next.ids.size;
  c.laterSeatsAdded += next.later - old.later;
  c.limitedSeatsAdded += next.limited - old.limited;
  c.overlapChange += next.both - old.both;
  const samePool = (p: Picked) => before.some((b) => b.pool === p.pool);
  const reassign = funded.some((p) => !samePool(p));
  if (!reassign && !funded.some((p) => p.index !== 0)) return;
  c.changedOpenings++;
  c.changedFunding += +reassign;
  for (const id of old.ids) {
    if (!next.ids.has(id)) {
      g.removed.add(id);
      c.peopleRemoved++;
    } else g.retained.add(id);
  }
  for (const id of next.ids)
    if (!old.ids.has(id)) {
      g.added.add(id);
      c.peopleAdded++;
    }
}

// Only the evaluator sees the independent Experiment 22 trajectory.
// Count a person once per group, even if involved in several openings.
function follow(
  team: Team,
  ids: Set<number>,
  prior: Decision,
  trial: Decision,
) {
  const out = {
    people: ids.size,
    offered: 0,
    met: 0,
    offerGained: 0,
    offerLost: 0,
    meetingGained: 0,
    meetingLost: 0,
  };
  for (const key of ids) {
    const pool = key % teamSize,
      id = Math.floor(key / teamSize);
    const start = team[pool].world.pool.w.tape.arrival[id];
    const a = prior.rows[pool].trial.run.history,
      b = trial.rows[pool].trial.run.history;
    const by28 = (week: number) => week >= start && week < start + 4;
    const offered = by28(b.first[id]),
      met = by28(b.completed[id]),
      had = by28(a.first[id]),
      was = by28(a.completed[id]);
    out.offered += +offered;
    out.met += +met;
    out.offerGained += +(!had && offered);
    out.offerLost += +(had && !offered);
    out.meetingGained += +(!was && met);
    out.meetingLost += +(was && !met);
  }
  return out;
}
export function evaluate(
  team: Team,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
  controls?: Parameters<typeof replayPolicy>[6],
) {
  const joint = methods.find((m) => m === arm);
  const base =
    arm === "firstDispatch" ||
    arm === "deadlineReserve" ||
    arm === "recalibrated" ||
    arm === "dynamic"
      ? arm
      : "guarded";
  const { decision, result } = replayPolicy(
    team,
    d,
    base,
    pace,
    config,
    joint,
    controls,
  );
  const stats = empty(),
    groups: Groups = {
      retained: new Set(),
      added: new Set(),
      removed: new Set(),
    };
  if (joint) {
    const served = decision.rows.map(
      (r, i) => recoveries(r.trial, team[i].base).served,
    );
    for (const w of decision.weeks) {
      if (w.week >= d.activeWeeks) {
        assert(!w.joint);
        continue;
      }
      const plan = w.joint;
      assert(plan && plan.method === joint);
      changes(plan, w.week, w.available, w.shiftCaps[0], stats, groups);
      for (const { pool, index } of plan.funded) {
        if (!index) continue;
        const t = w.tickets.find((t) => t.pool === pool),
          m = plan.menus.find((m) => m.pool === pool);
        assert(m && t && t.sent !== undefined && t.sent < shifts[0].end);
        stats.swaps++;
        // The 20-point benefit band in the transported partner ranking.
        stats.downBand += +(
          m.partners[0].rank >= 20 && m.partners[index].rank < 20
        );
        if (t.status !== "approved") continue;
        stats.swapsApproved++;
        stats.swapsMet += +(
          decision.rows[pool].trial.run.history.completed[t.partner] === w.week
        );
        stats.swapsRecovered += +served[pool].some(
          (r) => r.id === t.id && r.opened === t.opened,
        );
      }
    }
    assert.equal(stats.laterCovered, result.counts.laterFunded);
    assert.equal(stats.limitedCovered, result.counts.limitedFunded);
    assert.equal(
      stats.peopleFunded - stats.peopleBefore,
      stats.peopleAdded - stats.peopleRemoved,
    );
    if (arm !== "pooled") assert.equal(stats.peopleRemoved, 0);
  }
  return {
    decision,
    groups,
    result: {
      arm,
      counts: { ...result.counts, ...stats },
      changes: result.changes,
    },
  };
}
export type Result = ReturnType<typeof evaluate>["result"];
function simulateTeam(
  team: Team,
  d: StreamDesign,
  config: ReturnType<typeof configuration>,
) {
  const paced = arms.map((a) => evaluate(team, d, a, true, config));
  const prior = paced.find((t) => t.result.arm === "guarded");
  assert(prior);
  const audit = methods.map((method) => {
    const r = paced.find((r) => r.result.arm === method);
    assert(r);
    const count = (ids: Set<number>) =>
      follow(team, ids, prior.decision, r.decision);
    return {
      method,
      retained: count(r.groups.retained),
      added: count(r.groups.added),
      removed: count(r.groups.removed),
    };
  });
  const raw = [
    paced[0].result,
    ...five.map((a) => evaluate(team, d, a, false, config).result),
  ];
  return {
    first: team[0].index,
    raw,
    paced: paced.map((r) => r.result),
    audit,
  };
}
export type Row = ReturnType<typeof simulateTeam>;
export function simulate(panel: Panel, first: number, size: number) {
  const d = panels[panel];
  if (
    !Object.hasOwn(panels, panel) ||
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size % teamSize ||
    first < d.first ||
    first + size > d.first + d.pools
  )
    throw new Error("INVALID_JOINT_SAMPLE");
  const config = configuration(),
    rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize)
    rows.push(simulateTeam(streamTeam(i, d, config.setup), d, config));
  return rows;
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      simulate(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
