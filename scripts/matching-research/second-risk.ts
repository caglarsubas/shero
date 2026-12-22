// Frozen Experiment 11 forecasts on the state after a real first transfer.
// Evaluate every eligible week pair, including openings that a budget might
// decline. Outcomes are incremental to the same first transfer on its own.
import assert from "node:assert/strict";
import { prepare } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { simulate } from "./benchmark-staffing";
import {
  downstreamScores,
  predictor,
  type ShiftExample,
} from "./downstream-model";
import { openingPaths, references, scoreOpening } from "./downstream-sample";
import { shiftImpact } from "./shift-impact";
import { seed, sum } from "./simulate";

type Study = ReturnType<typeof prepare>;
type Path = ReturnType<typeof openingPaths>;
type Opening = Path["options"][number];
type History = Path["baseline"];

function label(path: Path, before: History, after: History, option: Opening) {
  assert.deepEqual(
    before.rounds.slice(0, option.week),
    after.rounds.slice(0, option.week),
  );
  const { later } = shiftImpact(
    path.pool.w.tape.arrival,
    path.pool.w.context.map((p) => p.constrained),
    before,
    after,
  );
  const example: ShiftExample = {
    features: option.features,
    lostMeeting: later.lostMeeting > 0,
    lostOffer: later.lostOffer > 0,
    gainedMeeting: later.gainedMeeting > 0,
  };
  return { week: option.week, example, later };
}

export function releaseExamples(study: Study, index: number) {
  const path = openingPaths(study, index);
  const { pool, roster, baseline } = path;
  const { previous } = references(study);
  return path.options.map((first) => {
    const options: Opening[] = [];
    // Generate new candidates on the changed queue. The no-release weeks
    // are not the admissible second weeks once a transfer has been spent.
    const one = simulate(
      pool,
      roster,
      previous,
      study,
      scoreOpening(pool, study, (features, week) => {
        if (week === first.week) assert.deepEqual(features, first.features);
        if (week > first.week) options.push({ features, week });
        return week === first.week;
      }),
    );
    assert.deepEqual(
      one.releases?.map((r) => r.week),
      [first.week],
    );
    const second = options.map((next) => {
      const two = simulate(
        pool,
        roster,
        previous,
        study,
        scoreOpening(pool, study, (features, week) => {
          if (week === next.week) assert.deepEqual(features, next.features);
          return week === first.week || week === next.week;
        }),
      );
      assert.deepEqual(
        two.releases?.map((r) => r.week),
        [first.week, next.week],
      );
      return label(path, one.history, two.history, next);
    });
    return { first: label(path, baseline, one.history, first), second };
  });
}

type Case = ReturnType<typeof label>;
const start = 39000;
const pools = 2000;

export function secondRisk() {
  const { summary } = loadFit();
  const model = { summary, predict: predictor(summary.heads) };
  const study = prepare();
  const first: Case[][] = [],
    second: Case[][] = [];
  let firstWithSecond = 0;
  for (let i = start; i < start + pools; i++) {
    const paths = releaseExamples(study, i);
    first.push(paths.map((p) => p.first));
    second.push(paths.flatMap((p) => p.second));
    firstWithSecond += paths.filter((p) => p.second.length).length;
  }
  // One row per intervention, not per person or independent pool. Report
  // distinct pools with each outcome to expose repeated branches.
  function describe(groups: Case[][]) {
    const rows = groups.flat();
    function counts(target: Exclude<keyof ShiftExample, "features">) {
      return {
        pools: groups.filter((g) => g.some((r) => r.example[target])).length,
        peopleAcrossBranches: sum(rows.map((r) => r.later[target])),
      };
    }
    return {
      represented: groups.filter((g) => g.length).length,
      openings: rows.length,
      lostMeeting: counts("lostMeeting"),
      lostOffer: counts("lostOffer"),
      gainedMeeting: counts("gainedMeeting"),
      metrics: rows.length
        ? downstreamScores(
            model,
            rows.map((r) => r.example),
          )
        : null,
    };
  }
  return {
    synthetic: true,
    version: 1,
    seed,
    start,
    pools,
    conditions: "standard",
    regime: "correlated",
    firstWithSecond,
    first: describe(first),
    second: describe(second),
  };
}
if (import.meta.main) console.log(JSON.stringify(secondRisk(), null, 2));
