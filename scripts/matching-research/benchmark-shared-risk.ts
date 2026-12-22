import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { LossScore } from "./async-risk";
import { prepare } from "./benchmark-adaptive";
import { lossLabels } from "./benchmark-async-risk";
import { clockRules } from "./benchmark-clock";
import { loadFit } from "./benchmark-downstream";
import { simulate } from "./benchmark-staffing";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import type { ConfirmWindow } from "./dynamic";
import { guaranteeController } from "./guarantee";
import {
  recoveryOutreach,
  syntheticChannel,
  type ResponseChannel,
} from "./renewal";
import { outreachAudit } from "./renewal-audit";
import { renewalWorld } from "./renewal-fixtures";
import { reviewRoster } from "./review-roster";
import { sharedCohorts, sharedRiskReport, type RiskPath } from "./shared-risk";

const shardSize = 2000;
type Split = keyof typeof sharedCohorts;

// The ordinary channel determines opt-in for both experiments. In the
// forced sample a response succeeds only if the proposed slot is feasible.
function replies(
  world: ReturnType<typeof renewalWorld>,
  index: number,
  forced: boolean,
): ResponseChannel {
  const ordinary = syntheticChannel(index, "standard", world);
  if (!forced) return ordinary;
  return {
    optedIn: ordinary.optedIn,
    ask(id, week, role, windows) {
      const mask = world.weeks[week].slots[id];
      const options =
        role === "move" ? (mask & (mask - 1) ? windows : 0) : windows & mask;
      return options
        ? { id, role, answer: "confirm", window: options & -options }
        : { id, role, answer: "silent" };
    },
  };
}

export function sampleSharedRisk(split: Split, first: number, pools: number) {
  const cohort = sharedCohorts[split];
  if (
    !Object.hasOwn(sharedCohorts, split) ||
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(pools) ||
    pools <= 0 ||
    first < cohort.first ||
    first + pools > cohort.first + cohort.pools
  )
    throw new Error("INVALID_COHORT");
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    arm = references(study).previous;
  const paths: RiskPath[] = [];
  for (let index = first; index < first + pools; index++) {
    const world = renewalWorld(index, "correlated"),
      { pool } = world;
    const roster = reviewRoster(index, world.weeks.length, "standard");
    const channel = replies(world, index, cohort.forced);
    const limited = pool.w.context.map((p) => p.constrained);
    // Exactly one planner per branch. A cutoff stops all further outreach,
    // while ordinary matching continues to the common end of follow-up.
    function run(through: number) {
      const control = guaranteeController(
        pool,
        study,
        predict,
        fit.cut.lossMax,
        "individual",
        clockRules.firstDispatch,
      );
      const planner = recoveryOutreach(
        "protectCredit",
        control.book,
        world.compatible,
        (t, i) => world.weeks[t].slots[i],
        channel,
      );
      const confirm: ConfirmWindow = (s, available) =>
        s.week <= through ? planner.confirm(s, available) : undefined;
      const { history } = simulate(pool, roster, arm, study, control.gate, {
        ...control,
        confirm,
        protectCredit: true,
      });
      return { history, contacts: planner.contacts };
    }
    const final = run(10);
    const requests = outreachAudit(world, final.contacts, final.history);
    const approved = final.contacts.filter((c) => c.confirmed);
    assert.equal(approved.length, requests.offered);
    const path: RiskPath = {
      pool: index,
      proposals: requests.requests,
      steps: [],
      loss: { offer: 0, meeting: 0, access: 0 },
    };
    paths.push(path);
    if (!approved.length) continue;
    const baseline = run(-1).history;
    let before = baseline;
    const label = (x: typeof baseline, y: typeof baseline): LossScore =>
      lossLabels(pool.w.tape.arrival, limited, x, y);
    for (const { week, id, partner } of approved) {
      const through = week === final.contacts.at(-1)?.week ? final : run(week);
      assert.deepEqual(
        through.contacts,
        final.contacts.filter((c) => c.week <= week),
      );
      const after = through.history;
      assert.deepEqual(
        before.rounds.slice(0, week),
        after.rounds.slice(0, week),
      );
      const a = Math.min(id, partner),
        b = Math.max(id, partner);
      const ordinary = before.rounds[week],
        expanded = after.rounds[week];
      assert.equal(expanded.selected.length, ordinary.selected.length + 1);
      for (const k of [
        "selected",
        "cancelled",
        "declined",
        "noShow",
      ] as const) {
        assert.deepEqual(
          expanded[k]?.filter((p) => p.a !== a || p.b !== b),
          ordinary[k],
        );
      }
      path.steps.push({ week, ...label(before, after) });
      before = after;
    }
    assert.deepEqual(before, final.history);
    path.loss = label(baseline, final.history);
  }
  return paths;
}

// Shard by pool, never by intervention. Retain deterministic cohort order.
export async function collectSharedRisk() {
  const execute = promisify(execFile);
  async function shard(split: Split, first: number): Promise<RiskPath[]> {
    const { stdout } = await execute(
      process.execPath,
      [
        "--import",
        "tsx",
        import.meta.filename,
        "--sample",
        split,
        String(first),
      ],
      { maxBuffer: 4 * 1024 * 1024 },
    );
    return JSON.parse(stdout);
  }
  async function collect(split: Split) {
    const { first, pools } = sharedCohorts[split];
    assert.equal(pools % shardSize, 0);
    const batches = await Promise.all(
      Array.from({ length: pools / shardSize }, (_, i) =>
        shard(split, first + i * shardSize),
      ),
    );
    return batches.flat();
  }
  const [training, validation, transfer] = await Promise.all([
    collect("training"),
    collect("validation"),
    collect("transfer"),
  ]);
  return { training, validation, transfer };
}
if (import.meta.main && process.argv[2] === "--sample")
  console.log(
    JSON.stringify(
      sampleSharedRisk(
        process.argv[3] as Split,
        Number(process.argv[4]),
        shardSize,
      ),
    ),
  );
else if (import.meta.main)
  console.log(
    JSON.stringify(sharedRiskReport(await collectSharedRisk()), null, 2),
  );
