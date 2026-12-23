import assert from "node:assert/strict";
import { expect, test, beforeAll } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import { loadModel as loadPrior } from "../scripts/matching-research/claimant-model";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { evidence } from "../scripts/matching-research/continuation-fit";
import {
  cellKey,
  decide,
  loadModel,
} from "../scripts/matching-research/continuation-model";
import { panels, run } from "../scripts/matching-research/continuation-panels";
import {
  tracker,
  history,
  probe,
  type Config,
  type Decide,
} from "../scripts/matching-research/continuation-replay";
import {
  partition,
  paced,
} from "../scripts/matching-research/continuation-sample";
import {
  forecast,
  loadModel as loadPrevious,
  reason,
} from "../scripts/matching-research/selective-model";
import { replayPolicy } from "../scripts/matching-research/standby-panels";
let config: Config;
const prior = loadPrior(),
  previous = loadPrevious();
const baseline: Decide = ({ pair }) =>
  reason("selective", forecast(previous, pair), previous.support) === "accept";
beforeAll(() => {
  config = configuration();
}, 180000);
function replay(i: number) {
  const d = panels[partition("train", i)],
    pace = paced(i),
    team = streamTeam(i, d, config.setup);
  const screen = tracker(prior, baseline);
  const { decision } = replayPolicy(
    team,
    d,
    "guarded",
    pace,
    config,
    "joint",
    screen.controls,
  );
  screen.check();
  return { events: screen.events, decision, team, d, pace };
}
test("concurrent nominations do not count as previous declines, even when the first is flipped", () => {
  const { events, team, d, pace, decision } = replay(710000);
  expect(
    events.map((e) => [e.change.week, e.state.history.team, e.accepted]),
  ).toEqual([
    [23, 0, false],
    [23, 0, false],
  ]);
  const original = structuredClone(decision.weeks[23].tickets);
  const flip = probe(
    team,
    d,
    pace,
    config,
    prior,
    baseline,
    decision,
    events[0],
  );
  expect([flip.before, flip.after]).toEqual([0, 3]);
  expect(decision.weeks[23].tickets).toEqual(original);
  const wrong = { ...events[0], change: { ...events[0].change, opened: 0 } };
  expect(() =>
    probe(team, d, pace, config, prior, baseline, decision, wrong),
  ).toThrow();
}, 180000);
test("earlier vetoes follow the desk, local pool and exact claim without resetting the opening", () => {
  const { events } = replay(710196);
  expect(events.map((e) => e.state.history)).toEqual([
    { team: 0, pool: 0, claim: 0, gap: 0 },
    { team: 1, pool: 0, claim: 0, gap: 4 },
    { team: 2, pool: 1, claim: 1, gap: 2 },
    { team: 3, pool: 1, claim: 0, gap: 1 },
  ]);
  const e = events[2].change;
  expect(history(events, { ...e, opened: e.opened - 1 }).claim).toBe(0);
  expect(history(events, { ...e, id: e.id + 1 }).claim).toBe(0);
  const accepted = events.map((a) => ({ ...a, accepted: true }));
  expect(history(accepted, e)).toEqual({ team: 0, pool: 0, claim: 0, gap: 0 });
}, 180000);
test("the counterfactual is always oriented toward the replacement on both accepted and refused histories", () => {
  for (const [first, accepted, gain, met, before, after] of [
    [726508, true, 1, 0, 1, 0],
    [710336, false, 0, 1, 3, 0],
    [726112, false, -1, 0, 0, 1],
  ] as const) {
    const { events, team, d, pace, decision } = replay(first);
    const e = events.at(-1);
    assert(e && e.state.history.team > 0);
    expect(e.accepted).toBe(accepted);
    const r = probe(team, d, pace, config, prior, baseline, decision, e);
    expect([r.before, r.after]).toEqual([before, after]);
    expect(+r.swap.offer - +r.original.offer).toBe(gain);
    expect(+r.swap.meeting - +r.original.meeting).toBe(met);
  }
}, 180000);
test("a real point-qualified substitution needs evidence for its own circumstances and preserves its funded claimant", () => {
  const { team, d, pace, events } = replay(710060);
  const s = events[0].state,
    m = loadModel();
  const decideHere = () => decide("continuation", m, d, pace, s);
  expect(decideHere().reason).toBe("sparse");
  const abstain = run(team, d, "continuation", pace, config, prior, m);
  const original = run(team, d, "unchanged", pace, config, prior, m);
  expect(abstain.result.counts).toEqual(original.result.counts);
  expect(abstain.result.changes).toEqual(original.result.changes);
  expect(abstain.trace).toHaveLength(1);
  const good = evidence(
    Array.from({ length: 40 }, (_, team) => ({
      team,
      offer: 1,
      meeting: 0,
      lost: false,
    })),
  );
  for (const key of [
    cellKey("after", "singleFlex", d, pace),
    cellKey("initial", "singleFlex", d, !pace),
    cellKey("initial", "singleSingle", d, pace),
    cellKey("initial", "singleFlex", panels.annual, pace),
    cellKey("initial", "singleFlex", panels.busy, pace),
    cellKey("initial", "singleFlex", panels.pressure, pace),
  ]) {
    m.support[key] = good;
    expect(decideHere().reason).toBe("sparse");
  }
  m.support[decideHere().key] = good;
  const result = run(team, d, "continuation", pace, config, prior, m);
  expect(result.result.counts).toMatchObject({
    swaps: 1,
    claimDisplaced: 0,
    peopleRemoved: 0,
    selectedWide: 0,
    replays: 1,
  });
  expect(result.trace).toMatchObject([
    { reason: "accept", before: 4, after: 4 },
  ]);
}, 180000);
