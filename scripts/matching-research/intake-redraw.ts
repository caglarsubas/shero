import assert from "node:assert/strict";
import { streamTeam, followUp } from "./continuous-trial";
import { condition, type Stage } from "./intake-sample";
import { profile } from "./intake-data";
import { predict, type Model } from "./intake-model";
import { difference, preview } from "./loss-sample";
import { comparePair } from "./loss-rule";
import { panels } from "./loss-references";
import type { Fit } from "./loss-model";
import { run, retain, score } from "./slot-replay";
import type { Instruments } from "./slot-references";
import { round } from "./immediate-scores";
import { sum } from "./simulate";
export const repetitions = 16;
export type Target = { team: number; pool: number; week: number };
export function draw(
  target: Target,
  stage: Stage,
  m: Instruments,
  model: Model,
  base: Fit,
  n = repetitions,
) {
  const { team: id, pool, week } = target;
  const ctx = condition(stage, id),
    d = panels[ctx.panel];
  assert(ctx.variable && Number.isInteger(n) && n > 0 && n <= repetitions);
  const start = (replicate?: number) => {
    const t = streamTeam(id, d, m.config.setup, {
      variable: true,
      redraw: replicate === undefined ? undefined : { after: week, replicate },
    });
    return { team: t, ...run(t, d, m) };
  };
  const original = start();
  const slot = original.slots.find((t) => t.week === week && t.pool === pool);
  assert(slot);
  const x = preview(original.team, original.decision, slot);
  const options = slot.options.filter((o) => o.qualified);
  assert(options.length >= 2);
  const prefix = (t: typeof original) => t.slots.filter((s) => s.week <= week);
  const admissions = new Set<string>();
  const replay = (path: typeof original) => {
    assert.deepEqual(prefix(path), prefix(original));
    assert.deepEqual(preview(path.team, path.decision, slot), x);
    admissions.add(
      JSON.stringify(
        path.team.map((t) =>
          t.world.pool.w.tape.arrival.filter((w) => w > week),
        ),
      ),
    );
    const branches = new Map([[0, path.decision]]);
    for (const o of options) {
      const changed = run(path.team, d, m, retain, {
        slot,
        index: o.index,
      }).decision;
      score(path.team, d, o, path.decision, changed);
      branches.set(o.index, changed);
    }
    return branches;
  };
  const pairs = options.flatMap((o) =>
    [0, ...options.map((t) => t.index)]
      .filter((j) => j !== o.index)
      .map((j) => {
        const a = o.index,
          b = j;
        const forecast = comparePair(base, x, a, b).future;
        const feature = profile(ctx, x, a, b, forecast.left);
        return {
          a,
          b,
          current: forecast.observedLeft,
          conditional: predict(model.fit, feature).actual,
        };
      }),
  );
  const values = (path: typeof original) => {
    const map = replay(path);
    return pairs.map(({ a, b }) => {
      const left = map.get(a),
        right = map.get(b);
      assert(left && right);
      return difference(x, path.team, left, right, d.activeWeeks + followUp);
    });
  };
  const first = values(original);
  const samples = Array.from({ length: n }, (_, i) => values(start(i)));
  return {
    ...target,
    draws: n,
    uniqueVolumes: admissions.size,
    directions: pairs.map((p, i) => ({
      ...p,
      original: +first[i].future,
      future: sum(samples.map((t) => +t[i].future)),
      single: sum(samples.map((t) => +t[i].futureSingle)),
      existing: sum(samples.map((t) => +(t[i].people.length > 0))),
    })),
  };
}
export type Redraw = ReturnType<typeof draw>;
// Each direction contributes its mean squared error across the extra paths.
// Replicates never increase the number of independent reviewer teams.
export function summarize(xs: Redraw[], between: boolean) {
  const directions = xs.flatMap((t) =>
    t.directions
      .filter((r) => !!r.b === between)
      .map((r) => ({ ...r, id: t.team, n: t.draws })),
  );
  if (!directions.length) return null;
  const n = sum(directions.map((t) => t.n));
  const metrics = (k: "current" | "conditional") => ({
    expected: round(sum(directions.map((t) => t.n * t[k]))),
    brier: round(
      sum(
        directions.map(
          (t) => t.future * (1 - t[k]) ** 2 + (t.n - t.future) * t[k] ** 2,
        ),
      ) / n,
    ),
  });
  return {
    teams: new Set(directions.map((t) => t.id)).size,
    slots: xs.length,
    directions: directions.length,
    draws: n,
    original: sum(directions.map((t) => t.original)),
    future: sum(directions.map((t) => t.future)),
    single: sum(directions.map((t) => t.single)),
    changed: directions.filter((t) => t.future > 0 && t.future < t.n).length,
    current: metrics("current"),
    conditional: metrics("conditional"),
  };
}
