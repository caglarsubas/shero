import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { controlled, empty, safeguards, type Rule } from "./claimant-control";
import { loadModel, type Model } from "./claimant-model";
import { emptyPairs, paired } from "./claimant-probe";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { evaluate, panels as previous, five, type Panel } from "./joint-panels";
import { teamSize } from "./shared-types";

export const panels = Object.fromEntries(
  Object.entries(previous).map(([k, d]) => [
    k,
    { ...d, first: d.first + 60000 },
  ]),
) as Record<Panel, StreamDesign & { first: number; pools: number }>;
export type { Panel };
export const primary = "claimant";
export const references = five;
export const six = [...references, primary] as const;
export const arms = ["firstDispatch", ...references, ...safeguards] as const;
type Arm = (typeof arms)[number];
type Team = ReturnType<typeof streamTeam>;
export function policy(
  team: Team,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
  model: Model,
) {
  const rule: Rule | undefined =
    arm === "joint" ? arm : safeguards.find((k) => k === arm);
  const controls = rule ? controlled(rule, model) : undefined;
  const base =
    arm === "firstDispatch" ||
    arm === "deadlineReserve" ||
    arm === "recalibrated" ||
    arm === "dynamic" ||
    arm === "guarded"
      ? arm
      : "joint";
  const { result, decision } = evaluate(team, d, base, pace, config, controls);
  const stats = controls?.counts ?? empty();
  if (controls) {
    assert.equal(controls.changes.length, result.counts.swaps);
    assert.equal(stats.selectedDownBand, result.counts.downBand);
    assert.equal(
      stats.lowerBand + stats.wideGap + stats.onlyProbability + stats.passBoth,
      stats.unrestricted,
    );
    if (arm !== "joint") assert.equal(stats.claimDisplaced, 0);
    if (arm === primary)
      assert.equal(
        stats.selectedDownBand + stats.selectedWide + stats.selectedDrop,
        0,
      );
  }
  const probe =
    pace && controls && (arm === "joint" || arm === primary)
      ? paired(team, d, config, model, arm, decision, controls.changes)
      : emptyPairs();
  // A one-switch replay and a full policy both measure lost offers,
  // against different comparators. Keep their fields disjoint.
  const counts = { ...result.counts, ...stats, ...probe };
  assert.equal(
    Object.keys(counts).length,
    Object.keys(result.counts).length +
      Object.keys(stats).length +
      Object.keys(probe).length,
  );
  assert.equal(
    counts.laterOfferLost,
    result.changes.laterOffers.filter((v) => v < 0).length,
  );
  assert.equal(
    counts.limitedOfferLost,
    result.changes.limitedOffers.filter((v) => v < 0).length,
  );
  return {
    arm,
    counts,
    changes: result.changes,
  };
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
    throw new Error("INVALID_CLAIMANT_SAMPLE");
  const config = configuration(),
    model = loadModel();
  const rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, config.setup);
    const paced = arms.map((a) => policy(team, d, a, true, config, model));
    const raw = [
      paced[0],
      ...six.map((a) => policy(team, d, a, false, config, model)),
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
