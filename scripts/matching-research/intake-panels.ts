import assert from "node:assert/strict";
import { streamTeam } from "./continuous-trial";
import { setting } from "./continuation-model";
import type { Panel } from "./screened-panels";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import { replayTeam } from "./slot-panels";
import {
  extract,
  instruments,
  range,
  replayReference,
  type Instruments,
  type Run,
} from "./slot-references";
import { preview } from "./loss-sample";
import { panels as prior } from "./loss-references";
import { choose as baseline } from "./loss-rule";
import { group } from "./intake-data";
import {
  choose,
  menus,
  modes,
  rule,
  type Policy,
  type Sources,
} from "./intake-rule";
import type { Model } from "./intake-model";

export const panels = Object.fromEntries(
  Object.entries(prior).map(([k, d]) => [k, { ...d, first: d.first + 300000 }]),
) as typeof prior;
export function branches(
  panel: Panel,
  first: number,
  size: number,
  m: Instruments = instruments(),
) {
  const d = range(panel, first, size, panels);
  return Array.from({ length: size / teamSize }, (_, i) => {
    const id = first + i * teamSize;
    const team = streamTeam(id, d, m.config.setup, { variable: variable(id) });
    const ordinary = extract(replayReference(team, d, "firstDispatch", m));
    return {
      ordinary,
      ...replayTeam(id, team, d, m, (slot, r) => ({
        people: preview(team, r, slot).people,
      })),
    };
  });
}
export type Branch = ReturnType<typeof branches>[number];
export function resolve(panel: Panel, b: Branch, model: Model, refs: Sources) {
  const d = range(panel, b.id, teamSize, panels);
  const c = { panel: setting(d), variable: variable(b.id) };
  // Isolate the visible menu before ranking. Branch effects are used only
  // after the selected indices have been fixed for all policies.
  const inputs = b.slots.map(({ pool, week, people, options }) => ({
    pool,
    week,
    people,
    options,
  }));
  const rated = inputs.map((t) => menus(t, c, model.fit, refs));
  const picks = Object.fromEntries(
    modes.map((k) => [k, choose(k, rated, c, model, refs.current)]),
  ) as Record<Policy, ReturnType<typeof choose>>;
  const old = baseline(
    rated.map((t) => t.current),
    refs.current,
    "pairedLoss",
  );
  assert.deepEqual(picks.current, old ? { i: old.i, index: old.index } : null);
  const decide = rule(model, refs.prior, refs.current, c);
  const online = inputs.flatMap((s, i) => {
    const index = decide(s);
    return index ? [{ i, index }] : [];
  });
  assert.deepEqual(online, picks.conditional ? [picks.conditional] : []);
  assert.equal(picks.openConditional?.i, picks.openCurrent?.i);
  assert.equal(picks.openPooled?.i, picks.openCurrent?.i);
  assert.equal(picks.qualifiedConditional?.i, picks.qualifiedCurrent?.i);
  const outcomes = Object.fromEntries(
    modes.map((k) => {
      const t = picks[k];
      const slot = t ? b.slots[t.i] : null;
      const option = slot?.options.find((o) => o.index === t?.index);
      const changed = slot?.choices.find((o) => o.index === t?.index);
      if (t)
        assert(
          changed && option?.open && (k.startsWith("open") || option.qualified),
        );
      const run = changed?.run ?? b.original;
      assert(
        run.first.length === b.people.length &&
          run.counts.swaps === +!!t &&
          run.counts.minutes > 0 &&
          run.counts.minutes <= 12 + 2 * d.activeWeeks,
      );
      return [k, run];
    }),
  ) as Record<Policy, Run>;
  assert(
    b.ordinary.first.length === b.people.length &&
      b.ordinary.counts.minutes === 0,
  );
  const rows = rated.flatMap((s) => s.conditional.tested);
  const trace = {
    slots: inputs.length,
    multipleOpen: rated.filter((t) => t.current.raw.length >= 2).length,
    qualified: rows.length,
    multipleQualified: rated.filter((t) => t.current.tested.length >= 2).length,
    priorPass: rated
      .flatMap((t) => t.current.tested)
      .filter((t) => t.reason === "pass").length,
    pass: rows.filter((t) => t.reason === "pass").length,
    member: rows.filter((t) => t.reason === "member").length,
    future: rows.filter((t) => t.reason === "future").length,
  };
  return {
    id: b.id,
    people: b.people,
    cell: group(c),
    ordinary: b.ordinary,
    picks,
    outcomes,
    trace,
    weeks: inputs.map((t) => t.week),
  };
}
export type Row = ReturnType<typeof resolve>;
if (import.meta.main)
  console.log(
    JSON.stringify(
      branches(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
