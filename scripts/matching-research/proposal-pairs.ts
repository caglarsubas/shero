import assert from "node:assert/strict";
import { overdue } from "./continuous-panels";
import {
  runStream,
  setupStream,
  streamTeam,
  type Candidate,
  type StreamDesign,
} from "./continuous-trial";
import { effects } from "./counterfactual-pairs";
import { loadInstrument, type Instrument } from "./counterfactual-model";
import {
  previous,
  proposalPolicy,
  type Input,
  type Rule,
} from "./proposal-state";
import type { Mode } from "./arrival-reservations";
import type { Proposal } from "./renewal";
import { teamSize, type DeskTicket } from "./shared-types";
import { sum } from "./simulate";

type Team = ReturnType<typeof streamTeam>;
type Setup = ReturnType<typeof setupStream>;
type Run = ReturnType<typeof runStream>;
export const stages = {
  train: { first: 270000, pools: 3072 },
  calibrate: { first: 274000, pools: 1024 },
  validate: { first: 276000, pools: 1024 },
  select: { first: 278000, pools: 1024 },
  audit: { first: 280000, pools: 1024 },
  confirm: { first: 282000, pools: 1024 },
} as const;
export type Stage = keyof typeof stages;
export const chunk = 256;
export function designFor(first: number) {
  const group = first / teamSize;
  if (!Number.isSafeInteger(group) || group < 0)
    throw new Error("INVALID_TEAM_OFFSET");
  const condition = Math.floor(group / 4) % 4;
  return {
    activeWeeks: group % 4 === 0 ? 52 : 26,
    pressure: condition === 3,
    busy: condition >= 2,
    paced: Math.floor(group / 16) % 2 === 1,
  };
}
export function disposition(t: DeskTicket) {
  if (t.status === "workload") return "workload";
  if (t.sent === undefined || t.status === "risk" || t.status === "closed")
    throw new Error("INVALID_PROPOSAL_DISPOSITION");
  if (t.status !== "incomplete") return t.status;
  const arrived = (at: number | null) => at !== null && at < 2880;
  if (t.events.some((e) => e.answer === "decline" && arrived(e.at)))
    return "decline";
  return t.events.some((e) => e.at !== null && !arrived(e.at))
    ? "late"
    : "silent";
}
export const outcomes = [
  "approved",
  "currentRepeat",
  "futureRepeat",
  "futureAccess",
  "otherAccess",
  "otherRepeat",
  "currentAccess",
  "laterGain",
  "laterLoss",
  "pairGain",
  "pairLoss",
  "recoveryGain",
  "recoveryLoss",
] as const;
export type Outcome = (typeof outcomes)[number];
export type Labels = Record<Outcome, boolean>;
type Plan = {
  pool: number;
  proposal: Proposal;
  input: Input;
  chosen: boolean;
  allow: boolean;
};
export type Example = {
  first: number;
  pool: number;
  week: number;
  claim: number;
  opened?: number;
  partner: number;
  x: number[];
  chosen: boolean;
  allow: boolean;
  status: ReturnType<typeof disposition>;
  oldAccess: number;
  oldRepeat: number;
  y: Labels;
  pairDelta: number;
  recoveryDelta: number;
};
function changes(team: Team, withAction: Run, skip: Run, plan: Plan) {
  let currentRepeat = false,
    futureRepeat = false,
    futureAccess = false,
    otherAccess = false,
    otherRepeat = false,
    currentAccess = false;
  let laterDelta = 0,
    pairDelta = 0,
    recoveryDelta = 0;
  const { week } = plan.proposal;
  for (const [i, x] of team.entries()) {
    const a = withAction.rows[i].trial,
      b = skip.rows[i].trial;
    const h = a.run.history,
      g = b.run.history;
    assert.deepEqual(h.rounds.slice(0, week), g.rounds.slice(0, week));
    const { arrival } = x.world.pool.w.tape;
    for (const [id, e] of effects(
      arrival,
      x.base.run.history,
      h,
      g,
    ).entries()) {
      const loss = e.lostOffer || e.lostMeeting;
      if (arrival[id] > 0)
        laterDelta += Number(e.gainedMeeting) - Number(e.lostMeeting);
      if (i !== plan.pool) {
        otherAccess ||=
          loss && (arrival[id] > 0 || x.world.pool.w.context[id].constrained);
        otherRepeat ||= e.added;
      } else if (arrival[id] > week) {
        futureAccess ||= loss;
        futureRepeat ||= e.added;
      } else {
        currentAccess ||=
          loss && (arrival[id] > 0 || x.world.pool.w.context[id].constrained);
        currentRepeat ||= e.added;
      }
    }
    pairDelta += a.run.row.counts.met - b.run.row.counts.met;
    recoveryDelta +=
      overdue(a, x.base).recovered - overdue(b, x.base).recovered;
  }
  return {
    currentRepeat,
    futureRepeat,
    futureAccess,
    otherAccess,
    otherRepeat,
    currentAccess,
    laterGain: laterDelta > 0,
    laterLoss: laterDelta < 0,
    pairGain: pairDelta > 0,
    pairLoss: pairDelta < 0,
    recoveryGain: recoveryDelta > 0,
    recoveryLoss: recoveryDelta < 0,
    pairDelta,
    recoveryDelta,
  };
}

// Every permissible partner for the next claimant is a separate comparison.
// A veto can be switched off only inside this synthetic labeling function.
// Eligibility, permission, workload, actual replies and all later decisions
// remain under their original rules on both paths.
export function allProposals(
  team: Team,
  d: StreamDesign,
  setup: Setup,
  instrument: Instrument,
  paced: boolean,
  rule: Rule = previous,
  submittedOnly = false,
  reservation?: Mode,
) {
  const decisions = new Map<string, Map<number, Plan>>();
  const policy = proposalPolicy(
    team,
    d,
    instrument,
    paced,
    rule,
    (c, input, choice, chosen) => {
      const key = `${c.snapshot.week}/${c.pool}`;
      const menu = decisions.get(key) ?? new Map<number, Plan>();
      const old = menu.get(c.proposal.partner);
      if (old) {
        assert(chosen && !old.chosen);
        assert.deepEqual(input, old.input);
        assert.equal(old.allow, choice.allow);
        old.chosen = true;
      } else
        menu.set(c.proposal.partner, {
          pool: c.pool,
          proposal: { ...c.proposal },
          input,
          chosen,
          allow: choice.allow,
        });
      decisions.set(key, menu);
    },
  );
  const observed = runStream(team, d, setup, { ...policy, reservation });
  function branch(plan: Plan, submit: boolean) {
    const { pool, proposal: q } = plan;
    const matches = (c: Candidate) =>
      c.pool === pool && c.snapshot.week === q.week;
    const other = proposalPolicy(team, d, instrument, paced, rule);
    let seen = 0;
    const run = runStream(team, d, setup, {
      ...other,
      reservation,
      rank(c) {
        if (matches(c)) return Number(c.proposal.partner === q.partner);
        return other.rank(c);
      },
      allow(c) {
        const permit = other.allow(c);
        if (!matches(c)) return permit;
        assert.deepEqual(c.proposal, q);
        seen++;
        return submit;
      },
    });
    assert.equal(seen, 1);
    assert.deepEqual(
      run.weeks.slice(0, q.week),
      observed.weeks.slice(0, q.week),
    );
    return run;
  }
  const result: Example[] = [];
  for (const menu of decisions.values()) {
    const options = [...menu.values()],
      chosen = options.filter((o) => o.chosen);
    assert.equal(chosen.length, 1);
    const best = chosen[0],
      week = best.proposal.week;
    if (submittedOnly && !best.allow) continue;
    const skip = best.allow ? branch(best, false) : observed;
    assert(!skip.weeks[week].tickets.some((x) => x.pool === best.pool));
    for (const plan of submittedOnly ? [best] : options) {
      const { pool, input, proposal: q, allow, chosen } = plan;
      assert.equal(q.id, best.proposal.id);
      const run = chosen && allow ? observed : branch(plan, true);
      const t = run.weeks[week].tickets.find((x) => x.pool === pool);
      assert(t && t.id === q.id && t.partner === q.partner);
      const status = disposition(t);
      const { pairDelta, recoveryDelta, ...events } = changes(
        team,
        run,
        skip,
        plan,
      );
      result.push({
        first: team[0].index,
        pool,
        week,
        claim: q.id,
        ...(reservation && { opened: q.opened }),
        partner: q.partner,
        x: input.x,
        chosen,
        allow,
        status,
        oldAccess: input.futureAccess,
        oldRepeat: input.futureRepeat,
        y: { approved: status === "approved", ...events },
        pairDelta,
        recoveryDelta,
      });
    }
  }
  assert.equal(
    result.filter((r) => r.chosen && r.allow).length,
    sum(observed.weeks.map((w) => w.tickets.length)),
  );
  return result;
}

export function sample(
  stage: Stage,
  first: number,
  pools: number = chunk,
  rule: Rule = previous,
) {
  const s = stages[stage];
  if (
    !Object.hasOwn(stages, stage) ||
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(pools) ||
    first % teamSize ||
    pools <= 0 ||
    pools % teamSize ||
    first < s.first ||
    first + pools > s.first + s.pools
  )
    throw new Error("INVALID_STAGE");
  const setup = setupStream(),
    instrument = loadInstrument(),
    rows: Example[] = [];
  for (let i = first; i < first + pools; i += teamSize) {
    const d = designFor(i);
    rows.push(
      ...allProposals(
        streamTeam(i, d, setup),
        d,
        setup,
        instrument,
        d.paced,
        rule,
        stage === "select" || stage === "audit" || stage === "confirm",
      ),
    );
  }
  return rows;
}
if (import.meta.main) {
  const stage = process.argv[2] as Stage;
  if (!["train", "calibrate", "validate"].includes(stage))
    throw new Error("INVALID_BEHAVIOR");
  console.log(
    JSON.stringify(
      sample(stage, Number(process.argv[3]), Number(process.argv[4] ?? chunk)),
    ),
  );
}
