import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  emptyRisk,
  fitRisk,
  riskCohorts,
  type LossCounts,
  type LossScore,
} from "./async-risk";
import { prepare } from "./benchmark-adaptive";
import { clockRules } from "./benchmark-clock";
import { loadFit } from "./benchmark-downstream";
import { simulate } from "./benchmark-staffing";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import type { ConfirmWindow, replay } from "./dynamic";
import { guaranteeController } from "./guarantee";
import {
  recoveryOutreach,
  syntheticChannel,
  type ResponseChannel,
} from "./renewal";
import { renewalWorld } from "./renewal-fixtures";
import { reviewRoster } from "./review-roster";
import { shiftImpact } from "./shift-impact";

type History = ReturnType<typeof replay>;
export function lossLabels(
  arrival: number[],
  limited: boolean[],
  base: History,
  trial: History,
): LossScore {
  const { all, later, oneWindow } = shiftImpact(arrival, limited, base, trial);
  return {
    offer: Number(all.lostOffer > 0),
    meeting: Number(all.lostMeeting > 0),
    access: Number(
      later.lostOffer +
        later.lostMeeting +
        oneWindow.lostOffer +
        oneWindow.lostMeeting >
        0,
    ),
  };
}

// One unaltered baseline per pool. Probe each week independently, so a
// hypothetical previous request never consumes a later contact allowance.
export function sampleRisk(first: number, pools: number) {
  if (
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(pools) ||
    pools <= 0 ||
    !Object.values(riskCohorts).some(
      (c) => first >= c.first && first + pools <= c.first + c.pools,
    )
  )
    throw new Error("INVALID_COHORT");
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    arm = references(study).previous;
  const counts = emptyRisk();
  for (let index = first; index < first + pools; index++) {
    const world = renewalWorld(index, "correlated"),
      { pool } = world;
    const roster = reviewRoster(index, world.weeks.length, "standard");
    const { optedIn } = syntheticChannel(index, "standard", world);
    // Force feasible responses only after the planner has proposed a
    // window. Never look ahead or preselect a pair by latent overlap.
    const channel: ResponseChannel = {
      optedIn,
      ask(id, week, role, windows) {
        const mask = world.weeks[week].slots[id];
        const options =
          role === "move" ? (mask & (mask - 1) ? windows : 0) : windows & mask;
        return options
          ? { id, role, answer: "confirm", window: options & -options }
          : { id, role, answer: "silent" };
      },
    };
    const candidates: { week: number; a: number; b: number }[] = [];
    function run(activate?: number) {
      const control = guaranteeController(
        pool,
        study,
        predict,
        fit.cut.lossMax,
        "individual",
        clockRules.firstDispatch,
      );
      const confirm: ConfirmWindow = (s, available) => {
        if (activate !== undefined && s.week !== activate) return;
        const planner = recoveryOutreach(
          "protectCredit",
          control.book,
          world.compatible,
          (t, i) => world.weeks[t].slots[i],
          channel,
        );
        const pair = planner.confirm(s, available);
        if (activate !== undefined) return pair;
        counts[s.week].proposals += planner.contacts.length;
        if (pair) candidates.push({ week: s.week, ...pair });
      };
      return simulate(pool, roster, arm, study, control.gate, {
        ...control,
        confirm,
        protectCredit: true,
      }).history;
    }
    const baseline = run();
    for (const { week, a, b } of candidates) {
      const trial = run(week);
      assert.deepEqual(
        trial.rounds.slice(0, week),
        baseline.rounds.slice(0, week),
      );
      const base = baseline.rounds[week],
        extra = trial.rounds[week];
      assert.deepEqual(
        extra.selected.filter((p) => p.a !== a || p.b !== b),
        base.selected,
      );
      assert.equal(extra.selected.length, base.selected.length + 1);
      for (const outcome of ["cancelled", "declined", "noShow"] as const) {
        assert.deepEqual(
          extra[outcome]?.filter((p) => p.a !== a || p.b !== b),
          base[outcome],
        );
      }
      const label = lossLabels(
        pool.w.tape.arrival,
        pool.w.context.map((p) => p.constrained),
        baseline,
        trial,
      );
      const row = counts[week];
      row.activations++;
      row.offer += label.offer;
      row.meeting += label.meeting;
      row.access += label.access;
    }
  }
  return counts;
}

export async function benchmarkAsyncRisk() {
  const execute = promisify(execFile);
  // The shard boundaries are pool boundaries. Combining only integer
  // counts makes fitting independent of worker completion order.
  async function shard(first: number) {
    const { stdout } = await execute(process.execPath, [
      "--import",
      "tsx",
      import.meta.filename,
      "--sample",
      String(first),
    ]);
    return JSON.parse(stdout) as LossCounts[];
  }
  async function collect(split: keyof typeof riskCohorts) {
    const { first, pools } = riskCohorts[split];
    const batches = await Promise.all(
      Array.from({ length: pools / 750 }, (_, i) => shard(first + i * 750)),
    );
    const all = emptyRisk();
    for (const batch of batches)
      for (const [week, row] of batch.entries()) {
        for (const k of Object.keys(row) as (keyof LossCounts)[])
          all[week][k] += row[k];
      }
    return all;
  }
  const [training, validation] = await Promise.all([
    collect("training"),
    collect("validation"),
  ]);
  return fitRisk(training, validation);
}
if (import.meta.main) {
  const data =
    process.argv[2] === "--sample"
      ? sampleRisk(Number(process.argv[3]), 750)
      : await benchmarkAsyncRisk();
  console.log(JSON.stringify(data, null, 2));
}
