import assert from "node:assert/strict";
import { sweep, type Mode } from "./arrival-reservations";
import { solve, type Method, type Menu } from "./joint-allocation";
import type { DeskTicket } from "./shared-types";
import type { Snapshot } from "./dynamic";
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
import {
  recoveryOutreach,
  syntheticChannel,
  type StandbyEvent,
} from "./renewal";
import type { renewalWorld } from "./renewal-fixtures";
import type { RosterWeek } from "./review-roster";
import { auditDesk } from "./shared-audit";
import {
  sharedDesk,
  type DeskOpening,
  type Pending,
  type Forecaster,
} from "./shared-desk";
import { teamSize, type SharedRule } from "./shared-types";

export type Assignment = {
  index: number;
  world: ReturnType<typeof renewalWorld>;
  roster: RosterWeek[];
};
export type StreamOptions = {
  activeWeeks: number;
  adaptive: boolean;
  paceBudget?: boolean;
  reservation?: Mode;
  recovery?: {
    firstSweep: 1 | 2;
    minimum: boolean;
    joint?: Method;
    planner?: (opening: DeskOpening, menus: Menu[]) => ReturnType<typeof solve>;
    standby?: (pool: number, event: StandbyEvent) => void;
  };
  opening?: (window: DeskOpening) => void;
  rank?: (
    pool: number,
    s: Snapshot,
    request: Pick<Pending, "proposal" | "arrival" | "oneWindow" | "due">,
    available: (a: number, b: number) => boolean,
    present: readonly number[],
  ) => number;
  consider: (
    pool: number,
    s: Snapshot,
    request: Pending,
    available: (a: number, b: number) => boolean,
    present: readonly number[],
  ) => boolean;
  committed: (
    pool: number,
    s: Snapshot,
    pairs: Pair[],
    approved: Pair | undefined,
  ) => void;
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
  options?: StreamOptions,
) {
  if (
    team.length !== teamSize ||
    new Set(team.map((p) => p.index)).size !== teamSize
  )
    throw new Error("INVALID_TEAM");
  const weeks = team[0].roster.length;
  const sizes = team.map((x) => x.world.pool.w.tape.arrival.length);
  if (
    team.some(
      (p) => p.roster.length !== weeks || p.world.weeks.length !== weeks,
    ) ||
    (options
      ? !Number.isSafeInteger(options.activeWeeks) ||
        options.activeWeeks < 1 ||
        options.activeWeeks > weeks
      : weeks !== 11)
  )
    throw new Error("INVALID_TEAM_HORIZON");
  if (
    options?.recovery &&
    (options.reservation !== "dynamic" ||
      (options.recovery.standby && !options.rank) ||
      (options.recovery.planner && options.recovery.joint !== "joint") ||
      (options.recovery.joint &&
        (!options.recovery.minimum || !options.recovery.standby)))
  )
    throw new Error("INVALID_RECOVERY_PLAN");
  const clocks = team.map((p, i) =>
    timingFixture(p.index, pace, options && { weeks, members: sizes[i] }),
  );
  const stream = options && {
    weeks,
    adaptive: options.adaptive,
    sizes,
    reservation: options.reservation && {
      mode: options.reservation,
      recovery: options.recovery,
      limited: (pool: number, id: number) =>
        team[pool].world.pool.w.context[id].constrained,
      weeks: options.activeWeeks,
      arrival: (pool: number, id: number) =>
        team[pool].world.pool.w.tape.arrival[id],
      expired: (t: DeskTicket, at: number = sweep) =>
        [t.id, t.partner].some((id) => clocks[t.pool].lapse(t.week, id) <= at),
    },
    pacing: options.paceBudget ? options.activeWeeks : undefined,
  };
  const desk = sharedDesk(policy, load, clocks, score, stream);
  const pending = Array<Pending | undefined>(teamSize).fill(undefined);
  let approvals: (Pair | undefined)[] = [];
  const staged: { menu: Menu; bind: (index: number) => void }[] = [];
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
        prepare(s, available, present) {
          week = s.week;
          if (options && week >= options.activeWeeks) return;
          const rank = options?.rank;
          const score = rank
            ? (proposal: Pending["proposal"]) => {
                const claim = controller.book.active(proposal.id);
                assert(claim);
                const { arrival, oneWindow, due } = claim;
                return rank(
                  pool,
                  s,
                  { proposal, arrival, oneWindow, due },
                  available,
                  present,
                );
              }
            : undefined;
          const fallback = options?.recovery?.standby;
          const standby = fallback
            ? (event: StandbyEvent) => fallback(pool, event)
            : undefined;
          const person = (id: number) => ({
            id,
            arrival: world.pool.w.tape.arrival[id],
            oneWindow: world.pool.w.context[id].constrained,
          });
          function commit(
            x: NonNullable<ReturnType<typeof planner.prepareRequest>>,
          ) {
            const claim = controller.book.active(x.proposal.id);
            assert(claim && claim.opened === x.proposal.opened);
            const { due, arrival, oneWindow } = claim;
            const request = {
              ...x,
              due,
              arrival,
              oneWindow,
              ...(options?.reservation && {
                partnerArrival: world.pool.w.tape.arrival[x.proposal.partner],
                ...(options.recovery && {
                  partnerLimited:
                    world.pool.w.context[x.proposal.partner].constrained,
                }),
              }),
            };
            if (
              options &&
              !options.consider(pool, s, request, available, present)
            ) {
              request.finish(undefined);
              if (options.recovery?.joint)
                throw new Error("JOINT_SCREEN_CHANGED");
              return;
            }
            pending[pool] = request;
          }
          if (options?.recovery?.joint) {
            assert(score && standby);
            const batch = planner.alternatives(s, available, score, standby);
            if (!batch) return;
            const { id, opened, kind } = batch.choices[0].proposal;
            staged.push({
              menu: {
                pool,
                claim: person(id),
                opened,
                kind,
                partners: batch.choices.map(({ proposal, rank }) => ({
                  ...person(proposal.partner),
                  rank,
                })),
              },
              bind: (index) => commit(batch.select(index)),
            });
          } else {
            const x = planner.prepareRequest(s, available, score, standby);
            if (x) commit(x);
          }
        },
        committed(s, pairs) {
          options?.committed(pool, s, pairs, approvals[pool]);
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
  for (let week = 0; week < weeks; week++) {
    const staff = team.map((p) => p.roster[week]);
    const opening = desk.opening(week, staff);
    options?.opening?.(opening);
    staged.length = 0;
    pending.fill(undefined);
    for (const q of queues) {
      const step = q.rounds.next();
      assert(!step.done && step.value === week);
    }
    const method =
      options && week < options.activeWeeks && options.recovery?.joint;
    const menus = staged.map((r) => r.menu);
    const planner = options?.recovery?.planner;
    const plan = method
      ? planner
        ? planner(opening, menus)
        : solve(opening, menus, method)
      : undefined;
    for (const { menu, bind } of staged) {
      // An unfunded claim keeps its preferred permitted partner for a
      // later release. Never preview a second response channel.
      assert(plan);
      bind(plan.funded.find((p) => p.pool === menu.pool)?.index ?? 0);
    }
    approvals = desk.schedule(week, staff, pending, plan);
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
    stream,
  );
  return { trials, audit, weeks: desk.weeks };
}
