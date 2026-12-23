import assert from "node:assert/strict";
import { prepare } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { renewalRunner } from "./benchmark-renewal";
import { streamHistory, type Checkpoint } from "./continuous-history";
import { streamImpact } from "./continuous-impact";
import { continuousWorld, streamRoster, type Intake } from "./continuous-world";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import { outreachAudit } from "./renewal-audit";
import type { Snapshot } from "./dynamic";
import type { Proposal } from "./renewal";
import { sharedReplay, type StreamOptions } from "./shared-replay";
import { loadSharedRisk } from "./shared-risk";
import { loadRisk } from "./async-risk";
import { teamSize, type SharedRule } from "./shared-types";

export type StreamDesign = {
  activeWeeks: number;
  busy: boolean;
  pressure: boolean;
};
export const followUp = 8;
export function setupStream() {
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    arm = references(study).previous;
  const initial = loadRisk(),
    repeated = loadSharedRisk();
  return { study, predict, arm, lossMax: fit.cut.lossMax, initial, repeated };
}
type Study = ReturnType<typeof setupStream>;
export function streamTeam(
  first: number,
  design: StreamDesign,
  setup: Study,
  intake?: Intake,
) {
  if (!Number.isSafeInteger(design.activeWeeks) || design.activeWeeks < 12)
    throw new Error("INVALID_DURATION");
  const { activeWeeks, pressure } = design,
    steps = activeWeeks + followUp;
  return Array.from({ length: teamSize }, (_, i) => {
    const index = first + i,
      world = continuousWorld(
        index,
        pressure ? "stress" : "correlated",
        steps,
        intake,
      );
    const roster = streamRoster(index, steps, pressure ? "tight" : "standard");
    const execute = renewalRunner(
      index,
      world,
      roster,
      "standard",
      setup.study,
      setup.predict,
      setup.lossMax,
      setup.arm,
    );
    return { index, world, roster, execute, base: execute("firstDispatch") };
  });
}
type Team = ReturnType<typeof streamTeam>;
// No reply channel or evaluator is exposed at this decision point.
export type Candidate = {
  pool: number;
  snapshot: Snapshot;
  proposal: Readonly<Proposal>;
  available: (a: number, b: number) => boolean;
  present: readonly number[];
  checkpoint: Checkpoint;
};
export type StreamPolicy = {
  desk: SharedRule;
  adaptive: boolean;
  model: "initial" | "repeated" | "none";
  gate?: (c: Checkpoint) => boolean;
  shield?: boolean;
  allow?: (candidate: Candidate) => boolean;
  rank?: (candidate: Candidate) => number;
  paceBudget?: boolean;
  reservation?: StreamOptions["reservation"];
  recovery?: StreamOptions["recovery"];
  opening?: StreamOptions["opening"];
  record?: StreamOptions["committed"];
};
export function runStream(
  team: Team,
  design: StreamDesign,
  setup: Study,
  policy: StreamPolicy,
) {
  const { activeWeeks, busy, pressure } = design;
  const books = team.map((x) =>
    streamHistory(
      (id) => x.world.pool.w.context[id].constrained,
      busy,
      pressure,
      activeWeeks,
    ),
  );
  const refused = { model: 0, shield: 0 };
  const { trials, weeks, audit } = sharedReplay(
    team,
    policy.desk,
    busy ? "busy" : "normal",
    pressure ? "slow" : "standard",
    (week, prior) => {
      // Intake never closes during dispatch. Hold the last ongoing-intake
      // bin fixed for legacy models instead of granting free terminal rounds.
      const t = Math.min(week, 6);
      if (policy.model === "initial") return setup.initial(t);
      if (policy.model === "repeated") return setup.repeated(t, prior);
      return { offer: 0, meeting: 0, access: 0 };
    },
    setup.study,
    setup.predict,
    setup.lossMax,
    setup.arm,
    {
      activeWeeks,
      adaptive: policy.adaptive,
      paceBudget: policy.paceBudget,
      reservation: policy.reservation,
      recovery: policy.recovery,
      opening: policy.opening,
      rank: policy.rank
        ? (i, s, req, available, present) => {
            const checkpoint = books[i].preview(s, req, available, false);
            const rank = policy.rank;
            assert(rank);
            return rank({
              pool: i,
              snapshot: s,
              proposal: req.proposal,
              available,
              present,
              checkpoint,
            });
          }
        : undefined,
      consider(i, s, req, available, present) {
        const c = books[i].preview(s, req, available);
        if (policy.shield && (c.doubles.length || c.fragile.length)) {
          refused.shield++;
          return false;
        }
        if (
          (policy.gate && !policy.gate(c)) ||
          (policy.allow &&
            !policy.allow({
              pool: i,
              snapshot: s,
              proposal: { ...req.proposal },
              available,
              present,
              checkpoint: c,
            }))
        ) {
          refused.model++;
          return false;
        }
        return true;
      },
      committed(i, s, selected, approved) {
        books[i].commit(s, selected, approved);
        policy.record?.(i, s, selected, approved);
      },
    },
  );
  const rows = team.map((x, i) => {
    const trial = trials[i],
      history = trial.run.history;
    const contact = outreachAudit(x.world, trial.contacts, history);
    const approvals = books[i].approvals;
    assert.equal(approvals.length, contact.offered);
    assert.equal(contact.omitted + contact.full, 0);
    if (!approvals.length) assert.deepEqual(history, x.base.run.history);
    return {
      trial,
      contact,
      approvals,
      impact: streamImpact(x, activeWeeks, x.base.run.history, history),
    };
  });
  return { rows, weeks, audit, refused };
}
