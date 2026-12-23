import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { controlled } from "./claimant-control";
import { loadModel as claimant } from "./claimant-model";
import { decide as continuation, loadModel as old } from "./continuation-model";
import { tracker, type Team, type State } from "./continuation-replay";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { decide as immediate, loadModel as previous } from "./immediate-model";
import { decide as joint, loadModel as earlier } from "./joint-gain-model";
import { evaluate } from "./joint-panels";
import { screening } from "./paired-control";
import { loadModel as paired } from "./paired-model";
import { decide as screened, loadModel as latest } from "./screened-model";
import { panels as priorPanels, twelve, type Panel } from "./screened-panels";
import { variable } from "./screened-sample";
import { review } from "./selective-control";
import { loadModel as selective } from "./selective-model";
import { teamSize } from "./shared-types";

export const panels = Object.fromEntries(
  Object.entries(priorPanels).map(([k, d]) => [
    k,
    { ...d, first: d.first + 200000 },
  ]),
) as typeof priorPanels;
export const referenceNames = ["firstDispatch", ...twelve] as const;
export type Reference = (typeof referenceNames)[number];
export const measures = [
  "minutes",
  "pairReviews",
  "people",
  "later",
  "limited",
  "both",
  "followUpPeople",
  "followUpMature",
  "outstanding",
  "repeated",
  "unrecovered",
  "laterRepeated",
  "limitedRepeated",
  "bothRepeated",
  "offered28",
  "met28",
  "laterOffered",
  "laterMet",
  "limitedOffered",
  "limitedMet",
  "bothOffered",
  "bothMet",
  "pairs",
  "recovered",
  "prompts",
  "swaps",
] as const;
export type Counts = Record<(typeof measures)[number], number>;
export function extract({ decision, result }: ReturnType<typeof evaluate>) {
  const counts = Object.fromEntries(
    measures.map((k) => [k, result.counts[k]]),
  ) as Counts;
  assert(Object.values(counts).every((v) => Number.isSafeInteger(v) && v >= 0));
  return {
    counts,
    first: decision.rows.flatMap((r) => r.trial.run.history.first),
  };
}
export type Run = ReturnType<typeof extract>;
export function roster(team: Team) {
  return team.flatMap(
    ({
      world: {
        pool: { w },
      },
    }) => w.tape.arrival.map((t, i) => [t, +w.context[i].constrained] as const),
  );
}
export function instruments() {
  return {
    config: configuration(),
    prior: claimant(),
    pair: paired(),
    choose: selective(),
    seven: old(),
    eight: earlier(),
    nine: previous(),
    thirty: latest(),
  };
}
export type Instruments = ReturnType<typeof instruments>;
// Reuse each published policy's live decision path. Save dates directly from
// the trial rather than rerunning its optional post-hoc diagnostic probes.
export function replayReference(
  team: Team,
  d: StreamDesign,
  k: Reference,
  m: Instruments,
) {
  const { prior, config } = m;
  if (
    k === "firstDispatch" ||
    k === "deadlineReserve" ||
    k === "recalibrated" ||
    k === "dynamic" ||
    k === "guarded" ||
    k === "joint"
  )
    return evaluate(team, d, k, true, config);
  if (k === "claimant" || k === "paired" || k === "selective") {
    const guard =
      k === "claimant"
        ? undefined
        : k === "paired"
          ? screening(k, m.pair, prior).guard
          : review(k, m.choose, prior).guard;
    const ctl = controlled(
      guard ? "comparable" : "claimant",
      prior,
      undefined,
      guard,
    );
    const r = evaluate(team, d, "joint", true, config, ctl);
    assert.equal(r.result.counts.swaps, ctl.changes.length);
    return r;
  }
  const choose = (s: State) => {
    switch (k) {
      case "continuation":
        return continuation(k, m.seven, d, true, s);
      case "jointGain":
        return joint(k, m.eight, d, true, s);
      case "fourWay":
        return immediate(k, m.nine, d, true, s);
      case "screened":
        return screened(k, m.thirty, m.nine, d, true, s);
      default:
        throw Error("UNKNOWN_SLOT_REFERENCE");
    }
  };
  const t = tracker(prior, (s) => choose(s).reason === "accept");
  const r = evaluate(team, d, "joint", true, config, t.controls);
  t.check();
  return r;
}
export function range(
  panel: Panel,
  first: number,
  size: number,
  catalog = panels,
) {
  const d = catalog[panel];
  if (
    !Object.hasOwn(catalog, panel) ||
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    first % teamSize ||
    size % teamSize ||
    first < d.first ||
    first + size > d.first + d.pools
  )
    throw Error("INVALID_SLOT_RANGE");
  return d;
}
export function references(
  panel: Panel,
  first: number,
  size: number,
  catalog = panels,
) {
  const d = range(panel, first, size, catalog),
    m = instruments();
  return Array.from({ length: size / teamSize }, (_, j) => {
    const id = first + j * teamSize;
    const team = streamTeam(id, d, m.config.setup, { variable: variable(id) });
    const runs = referenceNames.map((k) =>
      extract(replayReference(team, d, k, m)),
    );
    assert.equal(runs[0].counts.minutes, 0);
    return { id, people: roster(team), runs };
  });
}
export type Block = ReturnType<typeof references>[number];
if (import.meta.main)
  console.log(
    JSON.stringify(
      references(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
