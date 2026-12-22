import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import type { Load } from "./async-renewal";
import type { Pace } from "./async-timing";
import { timingFixture } from "./async-timing";
import type { prepare } from "./benchmark-adaptive";
import { clockRules } from "./benchmark-clock";
import type { Trial } from "./benchmark-renewal";
import { simulateRounds } from "./benchmark-staffing";
import type { predictor } from "./downstream-model";
import type { references } from "./downstream-sample";
import { guaranteeController } from "./guarantee";
import { recoveryOutreach, syntheticChannel } from "./renewal";
import type { renewalWorld } from "./renewal-fixtures";
import type { RosterWeek } from "./review-roster";
import { auditDesk } from "./shared-audit";
import { sharedDesk, type Pending, type Forecaster } from "./shared-desk";
import { teamSize, type SharedRule } from "./shared-types";

export type Assignment = {
  index: number;
  world: ReturnType<typeof renewalWorld>;
  roster: RosterWeek[];
};
export function sharedReplay(
  team: Assignment[],
  policy: SharedRule,
  load: Load,
  pace: Pace,
  score: Forecaster,
  study: ReturnType<typeof prepare>,
  predict: ReturnType<typeof predictor>,
  lossMax: number,
  arm: ReturnType<typeof references>["previous"],
) {
  if (
    team.length !== teamSize ||
    new Set(team.map((p) => p.index)).size !== teamSize
  )
    throw new Error("INVALID_TEAM");
  const desk = sharedDesk(
    policy,
    load,
    team.map((p) => timingFixture(p.index, pace)),
    score,
  );
  const pending = Array<Pending | undefined>(teamSize).fill(undefined);
  let approvals: (Pair | undefined)[] = [];
  const queues = team.map(({ world, roster, index }, pool) => {
    const controller = guaranteeController(
      world.pool,
      study,
      predict,
      lossMax,
      "individual",
      clockRules.firstDispatch,
    );
    const channel = syntheticChannel(index, "standard", world);
    let week = -1;
    const planner = recoveryOutreach(
      "protectCredit",
      controller.book,
      world.compatible,
      (t, id) => world.weeks[t].slots[id],
      {
        ...channel,
        optedIn: (id) => channel.optedIn(id) && !desk.stopped(pool, week, id),
      },
    );
    const rounds = simulateRounds(
      world.pool,
      roster,
      arm,
      study,
      controller.gate,
      {
        ...controller,
        protectCredit: true,
        prepare(s, available) {
          week = s.week;
          const x = planner.prepareRequest(s, available);
          if (!x) return;
          const claim = controller.book.active(x.proposal.id);
          assert(claim && claim.opened === x.proposal.opened);
          const { due, arrival, oneWindow } = claim;
          pending[pool] = { ...x, due, arrival, oneWindow };
        },
        confirm(s) {
          assert.equal(s.week, week);
          return approvals[pool];
        },
      },
    );
    return { controller, rounds, contacts: planner.contacts };
  });
  // The generator pauses after current eligibility, before staffing and
  // outcomes. All four decisions are frozen before any queue resumes.
  for (let week = 0; week < 11; week++) {
    pending.fill(undefined);
    for (const q of queues) {
      const step = q.rounds.next();
      assert(!step.done && step.value === week);
    }
    approvals = desk.schedule(
      week,
      team.map((p) => p.roster[week]),
      pending,
    );
  }
  const trials = queues.map(({ controller, rounds, contacts }): Trial => {
    const end = rounds.next();
    assert(end.done);
    return {
      controller,
      run: end.value,
      contacts,
      rows: controller.book.report(),
    };
  });
  const audit = auditDesk(
    policy,
    desk.weeks,
    team.map((p) => p.roster),
    trials.map((t) => t.contacts),
    score,
  );
  return { trials, audit, weeks: desk.weeks };
}
