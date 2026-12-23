import assert from "node:assert/strict";
import { settings } from "./claimant-sample";
import type { Team, Decision } from "./continuation-replay";
import { streamTeam, followUp } from "./continuous-trial";
import { panels } from "./loss-references";
import { labels } from "./screened-fit";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import type { Features } from "./slot-model";
import { instruments, type Instruments } from "./slot-references";
import { run, retain, score, type Slot } from "./slot-replay";

export const stages = {
  train: { first: 1600000, size: 2048 },
  calibrate: { first: 1620000, size: 1024 },
  evidence: { first: 1630000, size: 2048 },
  validate: { first: 1650000, size: 2048 },
} as const;
export type Stage = keyof typeof stages;
export function partition(stage: Stage, id: number) {
  if (
    !Object.hasOwn(stages, stage) ||
    !Number.isSafeInteger(id) ||
    id % teamSize
  )
    throw Error("INVALID_LOSS_SAMPLE");
  const { first, size } = stages[stage];
  const panel = settings[Math.floor((id - first) / size)];
  if (!panel) throw Error("OUTSIDE_LOSS_SAMPLE");
  return panel;
}
export type Waiting = {
  pool: number;
  id: number;
  age: number;
  single: boolean;
  later: boolean;
};
export type Input = {
  pool: number;
  week: number;
  people: Waiting[];
  options: Features[];
};
// Construct only the observed state before the dispatch. Index by pool
// and stable admission. A weekly admission count bounds access to the roster.
export function preview(team: Team, decision: Decision, slot: Slot): Input {
  const { week, pool } = slot;
  const options = slot.options.map(
    ({ index, key, nominee, open, qualified, x, people }) => ({
      index,
      key,
      nominee,
      open,
      qualified,
      x,
      people,
    }),
  );
  const local = options[0].people.map((v) => v.id);
  for (const o of options)
    assert.deepEqual(
      o.people.map((v) => v.id),
      local,
    );
  const people: Waiting[] = [];
  for (const [i, { world }] of team.entries()) {
    const { tape, context } = world.pool.w;
    const seen = new Set<number>();
    for (let t = 0; t <= week; t++) {
      for (const id of tape.weeks[t].withdrawals) seen.add(id);
      if (t < week)
        for (const e of decision.rows[i].trial.run.history.rounds[t].selected) {
          seen.add(e.a);
          seen.add(e.b);
        }
    }
    const n = world.weeks[week].slots.length;
    for (let id = 0; id < n; id++) {
      const age = week - tape.arrival[id];
      assert(age >= 0);
      if (age >= 4 || seen.has(id)) continue;
      if (i === pool && !local.includes(id)) continue;
      people.push({
        pool: i,
        id,
        age,
        single: context[id].constrained,
        later: tape.arrival[id] > 0,
      });
    }
  }
  assert.deepEqual(
    people
      .filter((t) => t.pool === pool)
      .map((t) => t.id)
      .sort((a, b) => a - b),
    local.slice().sort((a, b) => a - b),
  );
  return { week, pool, options, people };
}
type Path = { team: Team; decision: Decision };
export type Difference = {
  people: number[];
  future: boolean;
  futureSingle: boolean;
  delayed: number;
  missed: number;
};
// A positive event means choosing a makes this person later than b.
// Include loss of a timely first offer even when a later repair occurs.
export function difference(
  input: Input,
  team: Team,
  a: Decision,
  b: Decision,
  end: number,
): Difference {
  const people: number[] = [];
  let future = false,
    futureSingle = false,
    delayed = 0,
    missed = 0;
  for (const [pool, p] of team.entries()) {
    const { tape, context } = p.world.pool.w;
    const dates = (r: Decision) => r.rows[pool].trial.run.history.first;
    const x = dates(a),
      y = dates(b);
    assert(
      x.length === y.length &&
        x.length === tape.arrival.length &&
        end === tape.weeks.length,
    );
    for (const [id, w] of tape.arrival.entries()) {
      if (w + 4 > end || w + 4 <= input.week) continue;
      const t = x[id],
        s = y[id];
      if ((t >= 0 && t < input.week) || (s >= 0 && s < input.week))
        assert.equal(t, s);
      if (s < 0 || s >= w + 4 || (t >= 0 && t <= s)) continue;
      if (t >= 0 && t < w + 4) delayed++;
      else missed++;
      if (w > input.week) {
        future = true;
        futureSingle ||= context[id].constrained;
      } else {
        const index = input.people.findIndex(
          (v) => v.pool === pool && v.id === id,
        );
        assert(index >= 0, "Existing loss missing from pre-dispatch roster");
        people.push(index);
      }
    }
  }
  return { people, future, futureSingle, delayed, missed };
}
export function contrast(a: number, b: number, loss: Difference[]) {
  assert(a !== b && loss.length === 3);
  return {
    a,
    b,
    actual: loss[0],
    people: [...new Set(loss.flatMap((t) => t.people))].sort((x, y) => x - y),
    future: loss.some((t) => t.future),
    futureSingle: loss.some((t) => t.futureSingle),
  };
}
export type Contrast = ReturnType<typeof contrast>;
export function sample(id: number, stage: Stage, m: Instruments) {
  const panel = partition(stage, id),
    d = panels[panel];
  function start(suffix?: { after: number; cap: 1 | 5 }) {
    const team = streamTeam(id, d, m.config.setup, {
      variable: variable(id),
      suffix,
    });
    return { team, ...run(team, d, m) };
  }
  const original = start();
  const slots = original.slots.map((slot) => {
    const input = preview(original.team, original.decision, slot);
    function stress(cap: 1 | 5) {
      const res = start({ after: slot.week, cap });
      const prefix = (r: typeof original) =>
        r.slots.filter((t) => t.week <= slot.week);
      assert.deepEqual(prefix(res), prefix(original));
      assert.deepEqual(preview(res.team, res.decision, slot), input);
      return res;
    }
    const paths: Path[] = [original, stress(1), stress(5)];
    const branches = new Map<number, Decision[]>([
      [0, paths.map((t) => t.decision)],
    ]);
    const outcomes = slot.options.map((o) => {
      const switched = paths.map(
        (r) => run(r.team, d, m, retain, { slot, index: o.index }).decision,
      );
      branches.set(o.index, switched);
      const z = paths.map((r, j) =>
        score(r.team, d, o, r.decision, switched[j]),
      );
      return {
        index: o.index,
        partner: o.attempt.change.next,
        y: labels(z[0], z[1], z[2]),
        minutes: z[0].minutes,
      };
    });
    const pairs: Contrast[] = [];
    for (const [a, x] of branches)
      for (const [b, y] of branches) {
        if (a === b) continue;
        const losses = paths.map((p, j) =>
          difference(input, p.team, x[j], y[j], d.activeWeeks + followUp),
        );
        const r = contrast(a, b, losses);
        if (!b) {
          const target = outcomes.find((o) => o.index === a)?.y;
          assert(target);
          assert.equal(+(r.future || r.people.length > 0), target.robust);
          assert.equal(+r.actual.future, target.future);
          assert.equal(
            +(r.actual.future || r.actual.people.length > 0),
            target.first,
          );
        }
        pairs.push(r);
      }
    return {
      input,
      claim: slot.id,
      opened: slot.opened,
      old: slot.old,
      outcomes,
      pairs,
    };
  });
  return { id, panel, variable: variable(id), slots };
}
export type Sample = ReturnType<typeof sample>;
export type Observed = Sample["slots"][number];
export function collect(stage: Stage, first: number, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw Error("INVALID_LOSS_SAMPLE");
  partition(stage, first);
  partition(stage, first + size - teamSize);
  const m = instruments();
  return Array.from({ length: size / teamSize }, (_, i) =>
    sample(first + i * teamSize, stage, m),
  );
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      collect(
        process.argv[2] as Stage,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
