import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { run as continuation } from "../scripts/matching-research/continuation-panels";
import {
  individualNames,
  type DecisionState,
} from "../scripts/matching-research/counterfactual-state";
import { run as immediate } from "../scripts/matching-research/immediate-panels";
import { run as joint } from "../scripts/matching-research/joint-gain-panels";
import { run as screened } from "../scripts/matching-research/screened-panels";
import { variable } from "../scripts/matching-research/screened-sample";
import { policy } from "../scripts/matching-research/selective-panels";
import { observations } from "../scripts/matching-research/slot-fit";
import {
  apply,
  localFeatures,
  members,
  run,
  score,
  retain,
} from "../scripts/matching-research/slot-replay";
import { sample } from "../scripts/matching-research/slot-sample";
import {
  extract,
  instruments,
  panels,
  referenceNames,
  replayReference,
} from "../scripts/matching-research/slot-references";

const m = instruments();
const teamFor = (id: number, d = panels.standard) =>
  streamTeam(id, d, m.config.setup, { variable: variable(id) });
test("same opening and claimant, different admissible partners and different individual consequences", () => {
  const d = panels.standard,
    team = teamFor(1400408);
  const base = run(team, d, m);
  expect(base.slots).toHaveLength(1);
  const slot = base.slots[0];
  expect(slot).toMatchObject({
    week: 12,
    pool: 2,
    id: 37,
    opened: 11,
    old: 11,
  });
  const paths = slot.options.map((o) => {
    const other = run(team, d, m, retain, { slot, index: o.index });
    const direct = run(team, d, m, () => o.index);
    expect(extract(other)).toEqual(extract(direct));
    const ticket = (r: typeof base) =>
      r.decision.weeks[12].tickets.find((t) => t.pool === 2);
    expect(ticket(other)?.sent).toBe(ticket(base)?.sent);
    const out = score(team, d, o, base.decision, other.decision);
    return [
      o.attempt.change.next,
      out.access.all.delayed,
      out.access.all.missed,
      out.access.all.gains,
    ];
  });
  expect(paths).toEqual([
    [47, 1, 1, 7],
    [43, 0, 0, 0],
  ]);
  const p = base.decision.weeks[12].joint;
  assert(p);
  expect(() => apply(p, { ...slot, opened: slot.opened - 1 }, 1)).toThrow();
  expect(() => apply(p, { ...slot, id: 2 }, 1)).toThrow();
  expect(() => apply(p, slot, slot.count)).toThrow();
  expect(() => apply({ ...p, funded: [] }, slot, 1)).toThrow();
  expect(() =>
    run(team, d, m, retain, { slot: { ...slot, week: 10 }, index: 1 }),
  ).toThrow();
});
test("an earlier optimizer nomination can fail the forecast where another protected partner passes", () => {
  const d = panels.busy;
  const result = run(teamFor(1403668, d), d, m);
  const s = result.slots.find((t) => t.week === 19 && t.pool === 1);
  assert(s);
  expect(
    s.options.map((t) => [t.attempt.change.next, t.nominee, t.qualified]),
  ).toEqual([
    [67, false, true],
    [61, true, false],
    [51, false, false],
  ]);
  expect(
    new Set(s.options.map((t) => JSON.stringify(t.attempt.state.history))).size,
  ).toBe(1);
  expect(
    new Set(s.options.map((t) => JSON.stringify(t.people.map((p) => p.id))))
      .size,
  ).toBe(1);
  const pair = run(teamFor(1405024, d), d, m).slots.find(
    (t) => t.week === 13 && t.pool === 3,
  );
  expect(pair?.options.filter((o) => o.qualified)).toHaveLength(2);
});
test("local first-offer labels, unknown entrants, and changed post-decision arrivals stay separate", () => {
  const t = sample(1400076, "train", m);
  const a = t.slots[0].options[0];
  expect(a.people.filter((p) => p.actual).map((p) => p.id)).toEqual([26]);
  expect(a.people.every((p) => !p.actual || p.robust)).toBe(true);
  const people = observations("person", [a]);
  expect(people).toHaveLength(a.people.length);
  expect(observations("actualGivenPerson", [a])).toHaveLength(
    people.filter((t) => t.label).length,
  );
  const b = sample(1400456, "train", m).slots[0].options[0];
  expect(b.y).toMatchObject({ first: 0, robust: 1, low: 1, high: 1 });
  expect(b).toMatchObject({ future: 1, outside: 1 });
  expect(b.people.some((p) => p.robust)).toBe(false);
  expect(observations("futureGivenOutside", [b])[0].label).toBe(true);
  expect(observations("safeGain", [{ ...b, open: false }])).toHaveLength(0);
});
test("person previews exclude earlier offers, expired windows and mismatched identities", () => {
  const state = (changed: boolean): DecisionState => ({
    week: 4,
    common: [],
    members: [2, 4, 8].map((id) => ({
      id,
      later: true,
      limited: false,
      endpoint: changed,
      within28: id !== 8,
      features: individualNames.map(
        (k) =>
          +(
            (k === "priorOffers" && id === 4) ||
            (k === "connected" && changed)
          ),
      ),
    })),
  });
  const a = state(false),
    b = state(true);
  const local = members(a, b);
  expect(local.map((t) => t.id)).toEqual([2]);
  expect(local[0].x[localFeatures.indexOf("connectionChange")]).toEqual(1);
  b.members.reverse();
  expect(() => members(a, b)).toThrow();
});
test("all twelve frozen controls agree with their published paced policy implementations", () => {
  const d = panels.standard,
    team = teamFor(d.first);
  const { prior, config } = m;
  for (const k of referenceNames) {
    const original =
      k === "screened"
        ? screened(team, d, true, k, m.thirty, m.nine, { prior, config }).result
        : k === "fourWay"
          ? immediate(team, d, true, k, m.nine, { prior, config }).result
          : k === "jointGain"
            ? joint(team, d, true, k, m.eight, { prior, config }).result
            : k === "continuation"
              ? continuation(team, d, k, true, config, prior, m.seven).result
              : policy(team, d, k, true, config, prior, m.pair, m.choose);
    const x = extract(replayReference(team, d, k, m));
    expect(original.counts).toMatchObject(x.counts);
  }
}, 180000);
