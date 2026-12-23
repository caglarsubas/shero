import assert from "node:assert/strict";
import { controlled, type PartnerGuard } from "./claimant-control";
import { chances } from "./claimant-model";
import { possible } from "./continuation-model";
import {
  comparePartner,
  history,
  type Attempt,
  type Decision,
  type Team,
} from "./continuation-replay";
import type { StreamDesign } from "./continuous-trial";
import { individualNames, type DecisionState } from "./counterfactual-state";
import { decide } from "./immediate-model";
import { protectedPerson, type Plan } from "./joint-allocation";
import { evaluate } from "./joint-panels";
import { input } from "./paired-model";
import { comparable } from "./paired-sample";
import { impact, record, affected, loses } from "./screened-impact";
import type { Instruments } from "./slot-references";

export const localFeatures = [
  ...individualNames,
  "incumbent",
  "priorConnection",
  "priorOnlyLink",
  "priorShared",
  "connectionChange",
  "singleDeadline",
  "claimAtRisk",
  "replacementAtRisk",
] as const;
export const optionFeatures = [
  "pressure",
  "busy",
  "annual",
  "claimSingle",
  "nextSingle",
  "open",
  "post",
  "nominated",
  "gap",
  "immediate",
  "gain",
  "harm",
  "claimDeadline",
  "newDeadline",
  "claimReady",
  "newReady",
  "localCount",
  "priorNow",
  "nextNow",
] as const;
export type Person = { id: number; x: number[] };
export type Option = {
  index: number;
  key: string;
  nominee: boolean;
  open: boolean;
  qualified: boolean;
  x: number[];
  people: Person[];
  attempt: Attempt;
};
export type Slot = {
  week: number;
  pool: number;
  id: number;
  opened: number;
  old: number;
  count: number;
  options: Option[];
};
export type Choice = (s: Slot) => number;
export const retain: Choice = () => 0;
type Override = { slot: Slot; index: number };
const read = (x: number[], name: (typeof individualNames)[number]) =>
  x[individualNames.indexOf(name)];
// Only two contemporaneous previews of the same waiting roster reach the model.
export function members(a: DecisionState, b: DecisionState): Person[] {
  assert(a.week === b.week && a.members.length === b.members.length);
  return b.members.flatMap(({ id, features: x, within28 }, j) => {
    const { id: old, features: y } = a.members[j];
    assert(
      old === id &&
        read(x, "priorOffers") === read(y, "priorOffers") &&
        x.length === individualNames.length,
    );
    if (!within28 || read(x, "priorOffers") > 0) return [];
    return [
      {
        id,
        x: [
          ...x,
          read(y, "partner"),
          read(y, "connected"),
          read(y, "onlyLink"),
          read(y, "sharedLinks"),
          read(x, "connected") - read(y, "connected"),
          read(x, "limited") * read(x, "deadline"),
          read(x, "claim") * read(x, "deadline"),
          read(x, "partner") * read(x, "deadline"),
        ],
      },
    ];
  });
}
export function apply(plan: Plan, slot: Slot, index: number) {
  const p = plan.funded.find((t) => t.pool === slot.pool);
  const m = plan.menus.find((t) => t.pool === slot.pool);
  assert(p && m && p.index === 0 && plan.before.some((t) => t.pool === p.pool));
  assert(
    m.opened === slot.opened &&
      m.claim.id === slot.id &&
      m.partners[0].id === slot.old,
  );
  if (index === 0) return;
  const option = slot.options.find((t) => t.index === index);
  const other = m.partners[index];
  if (
    !option ||
    !other ||
    option.attempt.change.next !== other.id ||
    protectedPerson(m.partners[0], slot.week) ||
    !protectedPerson(other, slot.week) ||
    !comparable(m.partners[0].rank, other.rank)
  )
    throw Error("INVALID_SLOT_PARTNER");
  p.index = index;
}
// The earlier optimizer fixes funded claims, their order and the original
// partner. Keep every permitted substitute before signature pruning.
export function run(
  team: Team,
  d: StreamDesign,
  m: Instruments,
  choose: Choice = retain,
  override?: Override,
) {
  const views = new Map<string, DecisionState>();
  const key = (
    week: number,
    pool: number,
    id: number,
    opened: number,
    partner: number,
  ) => [week, pool, id, opened, partner].join("/");
  const events: Attempt[] = [],
    slots: Slot[] = [];
  let forced = 0,
    menus = 0,
    available = 0,
    locked = 0;
  const g: PartnerGuard = {
    allow: (menu, _i, _week, _read, before) =>
      before.some((p) => p.pool === menu.pool),
  };
  const ctl = controlled("comparable", m.prior, undefined, g);
  const observe = ctl.observe;
  ctl.observe = (c, row, p, selected, s) => {
    observe(c, row, p, selected, s);
    if (!selected && p.allow)
      views.set(
        key(
          c.proposal.week,
          c.pool,
          c.proposal.id,
          c.proposal.opened,
          c.proposal.partner,
        ),
        s,
      );
  };
  g.review = (change, menu, nominee, readPreview) => {
    const { week, pool, id, opened, old } = change;
    const prior = history(events, change);
    const first = menu.partners[0];
    const before = views.get(key(week, pool, id, opened, old));
    assert(before && first.id === old && !protectedPerson(first, week));
    const alternative = (i: number) => ({
      rank: menu.partners[i].rank,
      x: readPreview(week, menu, i),
    });
    const base = alternative(0);
    const options: Option[] = menu.partners.flatMap((person, index) => {
      if (
        !index ||
        !protectedPerson(person, week) ||
        !comparable(first.rank, person.rank)
      )
        return [];
      const after = views.get(key(week, pool, id, opened, person.id));
      assert(after);
      const partner = after.members.find((t) => t.id === person.id)?.features;
      const claim = after.members.find((t) => t.id === id)?.features;
      assert(partner && claim);
      const other = alternative(index),
        chosen = { rank: other.rank, probability: chances(m.prior, other.x) };
      const state = {
        pair: input({ base, other }, m.prior),
        partner,
        history: prior,
      };
      const attempt = {
        state,
        accepted: false,
        change: { ...change, next: person.id, chosen },
      };
      const f = decide("fourWay", m.nine, d, true, state);
      const people = members(before, after);
      const open = possible(state, "meeting");
      const x = [
        +d.pressure,
        +d.busy,
        +(d.activeWeeks === 52),
        +menu.claim.oneWindow,
        +person.oneWindow,
        +open,
        +(prior.team > 0),
        +(index === nominee),
        (first.rank - person.rank) / 0.05,
        f.f.immediate,
        f.f.gain,
        f.f.harm,
        read(claim, "deadline"),
        read(partner, "deadline"),
        read(claim, "readyNow"),
        read(partner, "readyNow"),
        people.length / 16,
        change.initial.probability.now,
        chosen.probability.now,
      ];
      return [
        {
          index,
          attempt,
          key: f.key,
          nominee: index === nominee,
          open,
          qualified: f.qualified,
          x,
          people,
        },
      ];
    });
    const top = options.find((t) => t.nominee);
    assert(top);
    assert.deepEqual(top.attempt.change, change);
    const slot = {
      week,
      pool,
      id,
      opened,
      old,
      count: menu.partners.length,
      options,
    };
    slots.push(slot);
    let index = choose(slot);
    if (
      override &&
      override.slot.pool === pool &&
      override.slot.week === week
    ) {
      assert.deepEqual(slot, override.slot);
      forced++;
      index = override.index;
    }
    const event = index === 0 ? top : options.find((t) => t.index === index);
    assert(event);
    events.push({ ...event.attempt, accepted: index !== 0 });
    return false;
  };
  const planner = ctl.planner;
  ctl.planner = (w, ms) => {
    const start = slots.length;
    const plan = planner(w, ms);
    for (const p of plan.before) {
      const mm = ms.find((t) => t.pool === p.pool);
      assert(mm);
      menus++;
      available += mm.partners.length - 1;
      locked += +protectedPerson(mm.partners[0], w.week);
    }
    const order = plan.funded.map((p) => p.pool);
    for (let j = start; j < slots.length; j++) {
      const event = events[j];
      const index = event.accepted
        ? slots[j].options.find(
            (t) => t.attempt.change.next === event.change.next,
          )?.index
        : 0;
      assert(index !== undefined);
      apply(plan, slots[j], index);
    }
    assert.deepEqual(
      plan.funded.map((p) => p.pool),
      order,
    );
    return plan;
  };
  const r = evaluate(team, d, "joint", true, m.config, ctl);
  assert.equal(forced, +!!override);
  assert.equal(r.result.counts.swaps, events.filter((e) => e.accepted).length);
  return { ...r, slots, events, menus, available, locked };
}
export function score(
  team: Team,
  d: StreamDesign,
  option: Option,
  base: Decision,
  other: Decision,
) {
  const { pool, week } = option.attempt.change;
  const y = comparePartner(team, option.attempt, base, other);
  const access = impact(team, d, week, pool, base, other);
  const from = base.weeks[week],
    to = other.weeks[week];
  const order = (w: typeof from) => w.joint?.funded.map((t) => t.pool);
  assert.deepEqual(order(from), order(to));
  const t = from.tickets.find((v) => v.pool === pool),
    u = to.tickets.find((v) => v.pool === pool);
  assert(
    t &&
      u &&
      t.kind === u.kind &&
      t.setup === u.setup &&
      t.reserve === u.reserve,
  );
  const { tape, context } = team[pool].world.pool.w;
  const first = (v: Decision, id: number) =>
    v.rows[pool].trial.run.history.first[id];
  const lost = option.people.flatMap(({ id }) => {
    const row = affected();
    record(
      row,
      tape.arrival[id],
      context[id].constrained,
      first(base, id),
      first(other, id),
      week,
      true,
      d.activeWeeks,
      tape.weeks.length,
    );
    assert.equal(row.all.people, 1);
    return loses(row.all) ? [id] : [];
  });
  assert(lost.length <= access.all.delayed + access.all.missed);
  return {
    ...y,
    access,
    lost,
    minutes: other.desk.minutes - base.desk.minutes,
  };
}
