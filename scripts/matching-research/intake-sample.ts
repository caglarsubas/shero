import assert from "node:assert/strict";
import { settings } from "./claimant-sample";
import { streamTeam, followUp } from "./continuous-trial";
import { panels } from "./loss-references";
import {
  contrast,
  difference,
  preview,
  type Observed,
  type Contrast,
} from "./loss-sample";
import { labels } from "./screened-fit";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";
import { instruments, type Instruments } from "./slot-references";
import { run, retain, score, type Slot } from "./slot-replay";

// Pool counts per setting. The separate annual challenge is never fitted,
// used for approval or pooled into the population estimates.
export const stages = {
  calibrate: { first: 1800000, size: 6144 },
  evidence: { first: 1840000, size: 2048 },
  validate: { first: 1860000, size: 4096 },
  challenge: { first: 1900000, size: 32768 },
} as const;
export type Stage = keyof typeof stages;
export function size(stage: Stage) {
  return stages[stage].size * (stage === "challenge" ? 1 : settings.length);
}
export function condition(stage: Stage, id: number) {
  if (
    !Object.hasOwn(stages, stage) ||
    !Number.isSafeInteger(id) ||
    id % teamSize
  )
    throw Error("INVALID_INTAKE_TEAM");
  const r = stages[stage],
    offset = id - r.first;
  if (offset < 0 || offset >= size(stage)) throw Error("OUTSIDE_INTAKE_STAGE");
  const panel =
    stage === "challenge" ? "annual" : settings[Math.floor(offset / r.size)];
  return { panel, variable: stage === "challenge" || variable(id) };
}
type Counts = { open: number; qualified: number };
export function inclusion(stage: Stage, { open, qualified }: Counts) {
  assert(
    Number.isInteger(open) &&
      Number.isInteger(qualified) &&
      qualified >= 0 &&
      open >= qualified,
  );
  if (stage === "challenge") return +(qualified >= 2);
  if (stage === "evidence") return +(qualified > 0);
  if (!open) return 0;
  return stage === "calibrate" && open === 1 && !qualified ? 0.25 : 1;
}
export function selected(
  stage: Stage,
  id: number,
  week: number,
  pool: number,
  count: Counts,
) {
  const p = inclusion(stage, count);
  return draws(`intake33/select/${week}/${pool}`, id)(4) < 4 * p;
}
export function sample(id: number, stage: Stage, m: Instruments) {
  const context = condition(stage, id),
    d = panels[context.panel];
  function start(suffix?: { after: number; cap: 1 | 5 }) {
    const team = streamTeam(id, d, m.config.setup, {
      variable: context.variable,
      suffix,
    });
    return { team, ...run(team, d, m) };
  }
  const original = start();
  const census = original.slots.map((t) => ({
    week: t.week,
    pool: t.pool,
    open: t.options.filter((o) => o.open).length,
    qualified: t.options.filter((o) => o.qualified).length,
  }));
  function replay(slot: Slot): Observed {
    const input = preview(original.team, original.decision, slot);
    function stress(cap: 1 | 5) {
      const r = start({ after: slot.week, cap });
      const prefix = (x: typeof r) =>
        x.slots.filter((t) => t.week <= slot.week);
      assert.deepEqual(prefix(r), prefix(original));
      assert.deepEqual(preview(r.team, r.decision, slot), input);
      return r;
    }
    const paths = [original, stress(1), stress(5)];
    const branches = new Map([[0, paths.map((x) => x.decision)]]);
    // Closed alternatives remain in the optimizer's original menu for audit
    // and nomination history. They are never paired targets or actions.
    const outcomes = slot.options
      .filter((o) => o.open)
      .map((o) => {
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
        const path = paths.map((t, i) =>
          difference(input, t.team, x[i], y[i], d.activeWeeks + followUp),
        );
        const r = contrast(a, b, path);
        if (!b) {
          const target = outcomes.find((o) => o.index === a)?.y;
          assert(target);
          assert.deepEqual(
            [
              +r.actual.future,
              +r.actual.futureSingle,
              ...path.map((t) => +(t.future || t.people.length > 0)),
            ],
            [
              target.future,
              target.futureSingle,
              target.first,
              target.low,
              target.high,
            ],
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
  }
  const slots = original.slots
    .filter((t, i) => selected(stage, id, t.week, t.pool, census[i]))
    .map(replay);
  return { id, ...context, census, slots };
}
export type Sample = ReturnType<typeof sample>;
export function collect(stage: Stage, first: number, n: number) {
  if (!Number.isSafeInteger(n) || n <= 0 || n % teamSize)
    throw Error("INVALID_INTAKE_SIZE");
  condition(stage, first);
  condition(stage, first + n - teamSize);
  const m = instruments();
  return Array.from({ length: n / teamSize }, (_, j) =>
    sample(first + teamSize * j, stage, m),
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
