import assert from "node:assert/strict";
import { settings } from "./claimant-sample";
import { streamTeam } from "./continuous-trial";
import { labels } from "./screened-fit";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import { instruments, panels, type Instruments } from "./slot-references";
import { run, score, retain, type Slot } from "./slot-replay";

export const stages = {
  train: { first: 1400000, size: 3072 },
  calibrate: { first: 1420000, size: 1536 },
  evidence: { first: 1430000, size: 4096 },
  validate: { first: 1460000, size: 2048 },
} as const;
export type Stage = keyof typeof stages;
export function partition(stage: Stage, id: number) {
  if (
    !Object.hasOwn(stages, stage) ||
    !Number.isSafeInteger(id) ||
    id % teamSize
  )
    throw Error("INVALID_SLOT_SAMPLE");
  const { first, size } = stages[stage],
    setting = settings[Math.floor((id - first) / size)];
  if (!setting) throw Error("OUTSIDE_SLOT_SAMPLE");
  return setting;
}
// Re-use a complete prefix but never the later roster for forecasting. Within
// a path, every alternative uses the exact same admissions and potential replies.
export function sample(id: number, stage: Stage, m: Instruments) {
  const panel = partition(stage, id),
    d = panels[panel];
  const base = (suffix?: { after: number; cap: 1 | 5 }) => {
    const team = streamTeam(id, d, m.config.setup, {
      variable: variable(id),
      suffix,
    });
    return { team, ...run(team, d, m) };
  };
  const main = base();
  const stress = (slot: Slot, cap: 1 | 5) => {
    const r = base({ after: slot.week, cap });
    const prefix = (p: typeof main) =>
      p.slots.filter((t) => t.week <= slot.week);
    assert.deepEqual(prefix(r), prefix(main));
    return r;
  };
  const slots = main.slots.map((slot) => {
    const low = stress(slot, 1),
      high = stress(slot, 5);
    return {
      week: slot.week,
      pool: slot.pool,
      claim: slot.id,
      opened: slot.opened,
      old: slot.old,
      count: slot.count,
      options: slot.options.map((o) => {
        const compare = (r: typeof main) => {
          const switched = run(r.team, d, m, retain, { slot, index: o.index });
          return score(r.team, d, o, r.decision, switched.decision);
        };
        const a = compare(main),
          b = compare(low),
          c = compare(high);
        const y = labels(a, b, c);
        const any = new Set([...a.lost, ...b.lost, ...c.lost]);
        const { index, nominee, x, open, key, qualified } = o;
        const people = o.people.map((p) => ({
          ...p,
          actual: a.lost.includes(p.id),
          robust: any.has(p.id),
        }));
        const future = +[a, b, c].some(
          (r) => r.access.future.delayed + r.access.future.missed > 0,
        );
        const outside = +[a, b, c].some(
          (r) => r.access.all.delayed + r.access.all.missed > r.lost.length,
        );
        return {
          index,
          partner: o.attempt.change.next,
          nominee,
          x,
          open,
          key,
          qualified,
          people,
          y,
          future,
          outside,
          minutes: a.minutes,
          actual: a.access,
          low: b.access,
          high: c.access,
        };
      }),
    };
  });
  return {
    id,
    panel,
    variable: variable(id),
    minutes: main.result.counts.minutes,
    menus: main.menus,
    available: main.available,
    locked: main.locked,
    slots,
  };
}
export type Sample = ReturnType<typeof sample>;
export type Example = Sample["slots"][number]["options"][number];
export function collect(stage: Stage, first: number, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw Error("INVALID_SLOT_SAMPLE");
  partition(stage, first);
  partition(stage, first + size - teamSize);
  const m = instruments();
  return Array.from({ length: size / teamSize }, (_, j) =>
    sample(first + j * teamSize, stage, m),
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
