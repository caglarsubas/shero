import assert from "node:assert/strict";
import type { configuration } from "./arrival-panels";
import { controlled, type Switch } from "./claimant-control";
import type { Model as Prior } from "./claimant-model";
import { compareSwitch, recordPair, type emptyPairs } from "./claimant-probe";
import type { streamTeam, StreamDesign } from "./continuous-trial";
import { individualNames } from "./counterfactual-state";
import { input, type Input } from "./paired-model";
import { nominations } from "./selective-sample";
import { replayPolicy } from "./standby-panels";

export type Team = ReturnType<typeof streamTeam>;
export type Config = ReturnType<typeof configuration>;
export type Decision = ReturnType<typeof replayPolicy>["decision"];
export type History = {
  team: number;
  pool: number;
  claim: number;
  gap: number;
};
export type State = { pair: Input; partner: number[]; history: History };
export type Attempt = { change: Switch; state: State; accepted: boolean };
export type Decide = (state: State) => boolean;

// A desk shares time across pools. Only decisions at strictly earlier
// openings form the history, even if several pools are funded this week.
export function history(events: Attempt[], next: Switch): History {
  const prior = events.filter((e) => !e.accepted && e.change.week < next.week);
  const local = prior.filter((e) => e.change.pool === next.pool);
  const last = prior.at(-1);
  return {
    team: prior.length,
    pool: local.length,
    claim: local.filter(
      (e) => e.change.id === next.id && e.change.opened === next.opened,
    ).length,
    gap: last ? next.week - last.change.week : 0,
  };
}

export function tracker(prior: Prior, decide: Decide, flip?: Attempt) {
  const events: Attempt[] = [];
  const preview = new Map<string, number[]>();
  const key = (
    pool: number,
    week: number,
    id: number,
    opened: number,
    partner: number,
  ) => [pool, week, id, opened, partner].join("/");
  let flipped = false,
    comparable = 0;
  const guard = nominations(
    (change, contrast) => {
      const { pool, week, id, opened, next } = change;
      const partner = preview.get(key(pool, week, id, opened, next));
      assert(partner && partner.length === individualNames.length);
      const state = {
        pair: input(contrast, prior),
        partner,
        history: history(events, change),
      };
      let accepted = decide(state);
      if (flip && flip.change.week === week && flip.change.pool === pool) {
        assert(!flipped);
        assert.deepEqual({ change, state, accepted }, flip);
        flipped = true;
        accepted = !accepted;
      }
      events.push({ change, state, accepted });
      return accepted;
    },
    () => {
      comparable++;
    },
  );
  const controls = controlled("comparable", prior, undefined, guard);
  const observe = controls.observe;
  controls.observe = (c, row, choice, selected, s) => {
    observe(c, row, choice, selected, s);
    if (selected || !choice.allow) return;
    const { week, id, opened, partner } = c.proposal;
    const person = s.members.find((p) => p.id === partner);
    assert(person?.endpoint);
    preview.set(key(c.pool, week, id, opened, partner), person.features);
  };
  return {
    events,
    controls,
    check() {
      assert.equal(flipped, !!flip);
      assert.equal(
        controls.changes.length,
        events.filter((e) => e.accepted).length,
      );
      assert(events.length <= comparable);
      return comparable;
    },
  };
}

export function comparePartner(
  team: Team,
  attempt: Attempt,
  original: Decision,
  swap: Decision,
) {
  const { pool, next, week } = attempt.change;
  const { before, after } = compareSwitch(attempt.change, original, swap);
  const arrival = team[pool].world.pool.w.tape.arrival[next];
  assert(arrival <= week);
  const a = original.rows[pool].trial.run.history,
    b = swap.rows[pool].trial.run.history;
  const seen = (t: number) => t >= arrival && t < week;
  assert.equal(seen(a.first[next]), seen(b.first[next]));
  assert.equal(
    seen(a.first[next]),
    !!attempt.state.partner[individualNames.indexOf("priorOffers")],
  );
  assert.equal(
    week - arrival < 4,
    !!attempt.state.partner[individualNames.indexOf("within28")],
  );
  const timely = (t: number) => t >= arrival && t < arrival + 4;
  const opportunity = (h: typeof a) =>
    h.rounds
      .slice(week, week + 4)
      .some((r) => r.selected.some((p) => p.a === next || p.b === next));
  assert(a.rounds.length >= week + 4 && b.rounds.length >= week + 4);
  const result = (h: typeof a) => ({
    offer: timely(h.first[next]),
    meeting: timely(h.completed[next]),
    opportunity: opportunity(h),
  });
  return { before, after, original: result(a), swap: result(b) };
}
export type Outcomes = ReturnType<typeof comparePartner>;

// Flip exactly one action, starting on the same tape and incoming history.
// Resume the same rule on the counterfactual branch, including its own
// subsequent abstention history. This routine is never called by the desk.
export function probe(
  team: Team,
  d: StreamDesign,
  pace: boolean,
  config: Config,
  prior: Prior,
  decide: Decide,
  actual: Decision,
  attempt: Attempt,
  accepted?: ReturnType<typeof emptyPairs>,
  inspect?: (original: Decision, swap: Decision) => void,
) {
  const other = tracker(prior, decide, attempt);
  const { decision } = replayPolicy(
    team,
    d,
    "guarded",
    pace,
    config,
    "joint",
    other.controls,
  );
  other.check();
  if (inspect)
    inspect(
      attempt.accepted ? decision : actual,
      attempt.accepted ? actual : decision,
    );
  if (!attempt.accepted) return comparePartner(team, attempt, actual, decision);
  const results = comparePartner(team, attempt, decision, actual);
  if (accepted)
    recordPair(accepted, team, attempt.change, decision, actual, results);
  return results;
}
