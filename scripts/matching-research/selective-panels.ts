import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { controlled } from "./claimant-control";
import { loadModel as loadPrior, type Model as Prior } from "./claimant-model";
import {
  panels as previous,
  policy as existing,
  seven,
  type Panel,
} from "./paired-panels";
import { emptyPairs, paired } from "./claimant-probe";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { evaluate } from "./joint-panels";
import { emptyEffects } from "./paired-control";
import { review, emptyDecisions, replayVetoes } from "./selective-control";
import {
  rules,
  loadModel as loadSelective,
  type Model as Selective,
} from "./selective-model";
import { loadModel, type Model } from "./paired-model";
import { teamSize } from "./shared-types";

export const panels = Object.fromEntries(
  Object.entries(previous).map(([k, d]) => [
    k,
    { ...d, first: d.first + 170000 },
  ]),
) as Record<Panel, StreamDesign & { first: number; pools: number }>;
export type { Panel };
export const primary = "selective";
export const references = seven;
export const eight = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...rules] as const;
type Arm = (typeof arms)[number];
export function policy(
  team: ReturnType<typeof streamTeam>,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
  prior: Prior,
  model: Model,
  selective: Selective,
) {
  if (
    arm !== "selective" &&
    arm !== "nominee" &&
    arm !== "selectedNet" &&
    arm !== "lossCap"
  ) {
    const result = existing(team, d, arm, pace, config, prior, model);
    return {
      arm,
      counts: { ...result.counts, ...emptyDecisions() },
      changes: result.changes,
    };
  }
  const make = () => review(arm, selective, prior),
    screen = make();
  const controls = controlled("comparable", prior, undefined, screen.guard);
  const { result, decision } = evaluate(
    team,
    d,
    "joint",
    pace,
    config,
    controls,
  );
  assert.equal(controls.changes.length, result.counts.swaps);
  const probe = pace
    ? paired(team, d, config, prior, "comparable", decision, controls.changes, {
        guard: () => make().guard,
        outcome: screen.outcome,
      })
    : emptyPairs();
  if (pace && arm === primary)
    replayVetoes(team, d, config, prior, selective, decision, screen);
  const counts = {
    ...result.counts,
    ...controls.counts,
    ...probe,
    ...emptyEffects(),
    ...screen.counts,
  };
  assert.equal(
    Object.keys(counts).length,
    [
      result.counts,
      controls.counts,
      probe,
      emptyEffects(),
      screen.counts,
    ].reduce((n, v) => n + Object.keys(v).length, 0),
  );
  assert.equal(
    counts.laterOfferLost,
    result.changes.laterOffers.filter((v) => v < 0).length,
  );
  assert.equal(
    counts.limitedOfferLost,
    result.changes.limitedOffers.filter((v) => v < 0).length,
  );
  return { arm, counts, changes: result.changes };
}
export type Result = ReturnType<typeof policy>;
export type Row = { first: number; raw: Result[]; paced: Result[] };
export function simulate(panel: Panel, first: number, size: number) {
  const d = panels[panel];
  if (
    !Object.hasOwn(panels, panel) ||
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size % teamSize ||
    first < d.first ||
    first + size > d.first + d.pools
  )
    throw new Error("INVALID_SELECTIVE_SAMPLE");
  const config = configuration(),
    prior = loadPrior(),
    model = loadModel(),
    selective = loadSelective();
  const rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, config.setup);
    const paced = arms.map((a) =>
      policy(team, d, a, true, config, prior, model, selective),
    );
    const raw = [
      paced[0],
      ...eight.map((a) =>
        policy(team, d, a, false, config, prior, model, selective),
      ),
    ];
    rows.push({ first: i, raw, paced });
  }
  return rows;
}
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
