import assert from "node:assert/strict";
import type { Team, Decision } from "./continuation-replay";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { outcomes } from "./joint-gain-fit";
import { loses } from "./screened-impact";
import type { Panel } from "./screened-panels";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import {
  modes,
  rule,
  rank,
  type Features,
  type Model,
  type Mode,
} from "./slot-model";
import {
  extract,
  range,
  roster,
  instruments,
  referenceNames,
  type Instruments,
  type Block,
} from "./slot-references";
import { retain, run, score, type Slot } from "./slot-replay";

export const active = [...referenceNames.slice(1), "individual"] as const;
export const diagnostics = ["screened", ...modes] as const;
export type Policy = (typeof active)[number] | Mode;
export function simulate(
  panel: Panel,
  first: number,
  size: number,
  m: Instruments = instruments(),
) {
  const d = range(panel, first, size);
  return Array.from({ length: size / teamSize }, (_, i) => {
    const id = first + i * teamSize;
    const team = streamTeam(id, d, m.config.setup, { variable: variable(id) });
    return replayTeam(id, team, d, m, () => ({}));
  });
}
// The additional state is constructed before any alternative outcomes are read.
export function replayTeam<T extends object>(
  id: number,
  team: Team,
  d: StreamDesign,
  m: Instruments,
  extra: (slot: Slot, decision: Decision) => T,
) {
  const r = run(team, d, m);
  const slots = r.slots.map((slot) => {
    // Observations and observations-only replays live outside the policy inputs.
    const options: Features[] = slot.options.map(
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
    const state = extra(slot, r.decision);
    const choices = slot.options.flatMap((o) => {
      if (!o.open) return [];
      const other = run(team, d, m, retain, { slot, index: o.index });
      const res = score(team, d, o, r.decision, other.decision);
      const y = outcomes(res);
      return [
        {
          index: o.index,
          run: extract(other),
          harm: +y.harm,
          immediate: +y.immediate,
          gain: +y.gain,
          delay: +y.delay,
          first: +loses(res.access.all),
          future: +loses(res.access.future),
          nonNominee: +!o.nominee,
        },
      ];
    });
    return {
      ...state,
      week: slot.week,
      pool: slot.pool,
      claim: slot.id,
      opened: slot.opened,
      old: slot.old,
      options,
      choices,
    };
  });
  return {
    id,
    people: roster(team),
    original: extract(r),
    menus: r.menus,
    slots,
  };
}
export type Replay = ReturnType<typeof simulate>[number];
export type Pick = Replay["slots"][number]["choices"][number];
// A team may change one slot. Before it does so its history equals retain.
// All later slots resume retain on the changed history. Thus an isolated
// replay is the full policy trajectory, not a sum of counterfactual effects.
export function pick(model: Model, slots: PickInputs[], mode: Mode) {
  const decide = rule(model, mode);
  for (const [i, slot] of slots.entries()) {
    const index = decide(slot.options);
    if (index) return { i, index };
  }
  return null;
}
type PickInputs = { options: Features[] };
export function combine(previous: Block, replay: Replay, model: Model) {
  assert.equal(previous.id, replay.id);
  assert.deepEqual(previous.people, replay.people);
  assert.equal(previous.runs.length, referenceNames.length);
  assert.deepEqual(previous.runs.at(-1), replay.original);
  const trace = {
    menus: replay.menus,
    slots: replay.slots.length,
    multi: 0,
    multiOpen: 0,
    multiPass: 0,
    alternatives: 0,
    qualified: 0,
    additional: 0,
    points: 0,
  };
  for (const s of replay.slots) {
    const rated = rank(model.fit, s.options),
      qs = rated.filter((t) => t.o.qualified);
    trace.multi += +(rated.length > 1);
    trace.multiOpen += +(rated.filter((t) => t.o.open).length > 1);
    trace.multiPass += +(qs.length > 1);
    trace.alternatives += rated.length;
    trace.qualified += qs.length;
    trace.additional += qs.filter((t) => !t.o.nominee).length;
    trace.points += rated.filter((t) => t.reason === "pass").length;
  }
  const decisions = modes.map((k) => {
    const selected = pick(model, replay.slots, k);
    if (!selected) return null;
    const s = replay.slots[selected.i],
      found = s.choices.find((t) => t.index === selected.index);
    assert(found && found.run.counts.swaps === 1);
    return found;
  });
  const runs = [
    ...previous.runs,
    ...decisions.map((t) => t?.run ?? replay.original),
  ];
  return { id: previous.id, people: previous.people, runs, trace, decisions };
}
export type Row = ReturnType<typeof combine>;
export const names = [...referenceNames, ...modes] as const;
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
