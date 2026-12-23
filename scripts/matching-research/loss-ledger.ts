import assert from "node:assert/strict";
import { audit } from "./benchmark-slot";
import { followUp } from "./continuous-trial";
import type { Branch } from "./loss-branches";
import type { Model } from "./loss-model";
import { choose, menu, modes, primary, type Mode } from "./loss-rule";
import { record, affected } from "./screened-impact";
import type { Model as Prior } from "./slot-model";
import { combine, names as oldNames } from "./slot-panels";
import { referenceNames, type Block, type Run } from "./slot-references";

export const arms = [
  ...referenceNames.slice(1),
  "individual",
  primary,
] as const;
export const diagnostics = ["individual", ...modes] as const;
export type Policy = (typeof arms)[number] | Mode;
export const direct = [
  "openGain",
  "openPeak",
  "openExisting",
  "openPaired",
] as const;
export function resolve(
  b: Block,
  r: Branch,
  m: Model,
  prior: Prior,
  weeks: number,
) {
  const original = combine(b, r, prior);
  audit(original, weeks);
  const menus = r.slots.map((t) => menu(m.fit, prior.fit, t));
  // No historical or future outcomes enter choose. A policy continues
  // with retain on its own changed history after this single intervention.
  const selections = modes.map((k) => choose(menus, m, k));
  const results = Object.fromEntries(
    referenceNames.map((k, i) => [k, b.runs[i]]),
  ) as Record<Policy, Run>;
  results.individual = original.runs[oldNames.indexOf("individual")];
  const decisions = modes.map((k, j) => {
    const s = selections[j];
    if (!s) {
      results[k] = r.original;
      return null;
    }
    const slot = r.slots[s.i];
    const c = slot.choices.find((v) => v.index === s.index);
    assert(
      c && c.run.counts.swaps === 1 && c.run.counts.minutes <= 12 + 2 * weeks,
    );
    results[k] = c.run;
    const { run: _, ...effects } = c;
    return { slot: s.i, week: slot.week, ...effects };
  });
  const selected = decisions.slice(0, direct.length);
  assert(selected.every((t) => t?.slot === selected[0]?.slot));
  const qualified = menus.flatMap((t) => t.tested);
  const trace = {
    slots: menus.length,
    multi: menus.filter((t) => t.raw.length >= 2).length,
    qualified: qualified.length,
    choices: menus.filter((t) => t.tested.length >= 2).length,
    pass: qualified.filter((t) => t.reason === "pass").length,
  };
  return { id: b.id, people: b.people, results, decisions, trace };
}
export type Row = ReturnType<typeof resolve>;
export function headToHead(
  rows: Row[],
  on: boolean[],
  weeks: number,
  before: (typeof direct)[number],
) {
  const loss = affected(),
    gain = affected();
  let exposed = 0,
    different = 0;
  const anchor = modes.indexOf(before),
    alt = modes.indexOf("openPaired");
  for (const [i, r] of rows.entries()) {
    if (!on[i]) continue;
    const left = r.decisions[alt],
      right = r.decisions[anchor];
    if (!left && !right) continue;
    assert(
      left && right && left.slot === right.slot && left.week === right.week,
    );
    exposed++;
    if (left.index === right.index) continue;
    different++;
    const a = r.results.openPaired.first,
      b = r.results[before].first;
    for (const [j, [w, single]] of r.people.entries()) {
      record(
        loss,
        w,
        !!single,
        b[j],
        a[j],
        left.week,
        true,
        weeks,
        weeks + followUp,
      );
      record(
        gain,
        w,
        !!single,
        a[j],
        b[j],
        left.week,
        true,
        weeks,
        weeks + followUp,
      );
    }
  }
  const split = (r: typeof loss) => {
    const { all, future, single, futureSingle } = r;
    assert(future.delayed <= all.delayed && future.missed <= all.missed);
    return {
      existing: {
        delayed: all.delayed - future.delayed,
        missed: all.missed - future.missed,
        single:
          single.delayed +
          single.missed -
          futureSingle.delayed -
          futureSingle.missed,
      },
      future: {
        delayed: future.delayed,
        missed: future.missed,
        single: futureSingle.delayed + futureSingle.missed,
      },
    };
  };
  return { before, exposed, different, loss: split(loss), gain: split(gain) };
}
