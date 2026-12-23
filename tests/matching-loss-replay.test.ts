import { expect, test } from "vitest";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import {
  validateInput,
  vectors,
} from "../scripts/matching-research/loss-features";
import {
  label,
  unordered,
  examples,
} from "../scripts/matching-research/loss-fit";
import { panels } from "../scripts/matching-research/loss-references";
import {
  preview,
  sample,
  type Observed,
} from "../scripts/matching-research/loss-sample";
import { variable } from "../scripts/matching-research/screened-sample";
import { instruments } from "../scripts/matching-research/slot-references";
import { run } from "../scripts/matching-research/slot-replay";

const m = instruments();
function at(id: number, week: number): Observed {
  const s = sample(id, "train", m).slots.find((t) => t.input.week === week);
  if (!s) throw Error("MISSING_TRAINING_DECISION");
  validateInput(s.input);
  return s;
}
test("two deadline-eligible partners can cost different people an offer in opposite directions", () => {
  const s = at(1600312, 25);
  expect(s.input.options.map((o) => o.open)).toEqual([true, true]);
  expect(s.outcomes.map((t) => t.partner)).toEqual([75, 73]);
  expect(unordered(s)).toHaveLength(3);
  expect(s.pairs).toHaveLength(6);
  for (const [a, b, id, missed] of [
    [1, 2, 73, 1],
    [2, 1, 75, 0],
  ]) {
    const y = label(s, a, b).actual;
    expect(
      y.people.map((i) => [s.input.people[i].pool, s.input.people[i].id]),
    ).toEqual([[1, id]]);
    expect(y).toMatchObject({ future: false, missed, delayed: 1 - missed });
  }
  expect(() => label(s, 2, 2)).toThrow();
}, 30000);
test("a later admission counts only as future risk, including if limited to one window", () => {
  const s = at(1600260, 13);
  expect(s.input.options.map((o) => o.open)).toEqual([true, false]);
  expect(label(s, 1, 2).actual).toEqual({
    people: [],
    future: true,
    futureSingle: true,
    delayed: 0,
    missed: 1,
  });
  const reverse = label(s, 2, 1).actual;
  expect(reverse).toMatchObject({ future: false, missed: 2 });
  expect(reverse.people.map((i) => s.input.people[i].id)).toEqual([41, 44]);
}, 30000);
test("a loss elsewhere in the reviewer team is not silently assigned to the local pool", () => {
  const s = at(1600092, 20),
    y = label(s, 0, 1).actual;
  expect(y).toMatchObject({ future: true, missed: 2 });
  expect(y.people).toHaveLength(1);
  expect(s.input.people[y.people[0]].pool).not.toBe(s.input.pool);
}, 30000);
test("arrival stress can add a future loss without manufacturing an observed loss", () => {
  const s = at(1600052, 21);
  expect(label(s, 0, 1)).toMatchObject({
    future: true,
    actual: { future: false, delayed: 1, missed: 0 },
  });
}, 30000);
test("a multi-qualified menu contributes one example per unordered pair per person", () => {
  const r = sample(1607108, "train", m),
    s = r.slots.find((t) => t.input.week === 40);
  if (!s) throw Error("MISSING_ANNUAL_MENU");
  expect(s.input.options.filter((o) => o.qualified)).toHaveLength(2);
  const data = [{ ...r, slots: [s] }];
  expect(examples("future", data)).toHaveLength(3);
  expect(examples("existing", data)).toHaveLength(3);
  expect(examples("person", data)).toHaveLength(3 * s.input.people.length);
}, 30000);
test("the preview cannot read later admissions, same-week choices or eventual first dates", () => {
  const id = 1600312,
    d = panels.standard;
  const team = streamTeam(id, d, m.config.setup, { variable: variable(id) });
  const r = run(team, d, m),
    slot = r.slots.find((t) => t.week === 25);
  if (!slot) throw Error("MISSING_PREVIEW");
  const input = preview(team, r.decision, slot);
  function forbid(obj: object, key: string | number) {
    Object.defineProperty(obj, key, {
      get() {
        throw Error("FUTURE_READ");
      },
    });
  }
  for (const [pool, { world }] of team.entries()) {
    const { tape, context } = world.pool.w;
    const n = world.weeks[slot.week].slots.length;
    for (let i = n; i < tape.arrival.length; i++) {
      forbid(tape.arrival, i);
      forbid(context, i);
    }
    const h = r.decision.rows[pool].trial.run.history;
    forbid(h, "first");
    for (let j = slot.week; j < tape.weeks.length; j++) {
      forbid(h.rounds, j);
      if (j > slot.week) {
        forbid(tape.weeks, j);
        forbid(world.weeks, j);
      }
    }
  }
  const safe = preview(team, r.decision, slot);
  expect(safe).toEqual(input);
  validateInput(safe);
  expect(vectors(safe, 1, 2).team).toEqual(vectors(input, 1, 2).team);
}, 30000);
