import assert from "node:assert/strict";
import { totals } from "./benchmark-adaptive";
import { chooseDynamicPolicy, methods } from "./benchmark-dynamic";
import { simulate } from "./benchmark-staffing";
import { streamImpact } from "./continuous-impact";
import { panels } from "./continuous-panels";
import { followUp, setupStream, streamTeam } from "./continuous-trial";
import { replay } from "./dynamic";
import { forecast } from "./forecast";
import { asOf } from "./preference-fixtures";
import { proactiveMatching } from "./proactive";
import { protectedMatching } from "./protected";
import { teamSize } from "./shared-types";
import { seed, sum } from "./simulate";
import { uncertaintyMatching } from "./uncertainty";
import { OpportunityHistory } from "./underserved";

export const oldPolicies = [
  "product",
  "hybrid",
  "dynamic",
  "uncertainty",
  "protected",
  "proactive",
  "stackMulti",
  "selectedGuard",
  "protectedOpening",
  "adaptiveBudget",
  "individual",
  "firstDispatch",
] as const;
type Old = (typeof oldPolicies)[number];
type Team = ReturnType<typeof streamTeam>;
type Study = ReturnType<typeof setupStream>;
function earlier(name: Old, x: Team[number], setup: Study) {
  const { world, base, roster, execute, index } = x;
  const { study, arm } = setup;
  if (name === "firstDispatch") return base.run.history;
  if (name === "adaptiveBudget" || name === "individual")
    return execute(name).run.history;
  if (
    name === "stackMulti" ||
    name === "selectedGuard" ||
    name === "protectedOpening"
  ) {
    const chosen =
      name === "protectedOpening"
        ? arm
        : study.arms.find((a) => a.policy === name);
    assert(chosen);
    return simulate(world.pool, roster, chosen, study).history;
  }
  const { pool } = world,
    { profiles, tape, context } = pool.w;
  const ledger = new OpportunityHistory(tape.arrival.length);
  return replay(
    tape,
    { base: roster.map((r) => r.base), addSlot: () => false },
    (s) => {
      const select = () => {
        if (
          name === "uncertainty" ||
          name === "protected" ||
          name === "proactive"
        ) {
          // These solvers accept only local IDs 0..39. Only the opportunity
          // ledger and event replay need the permanent stream identifier.
          const local = { ...s, ids: s.ids.map((_, i) => i) };
          const signals = s.ids.map((id) => context[id]),
            people = s.ids.map((id) => profiles.people[id]);
          const now = asOf + s.week * 168 * 3600000;
          if (name === "uncertainty")
            return uncertaintyMatching(
              local,
              people,
              now,
              forecast(local, signals, index),
            );
          if (name === "protected")
            return protectedMatching(local, people, now, signals, study.guard);
          return proactiveMatching(
            local,
            people,
            now,
            signals,
            study.guard,
            ledger.prior(s),
          );
        }
        const selected = methods.find((p) =>
          typeof p === "string" ? p === name : p.policy === name,
        );
        assert(selected);
        return chooseDynamicPolicy(s, profiles, selected);
      };
      const pairs = select();
      ledger.record(s, pairs);
      return pairs;
    },
    pool.resolve,
  );
}
export function continuousControls(pools = 256) {
  if (
    !Number.isSafeInteger(pools) ||
    pools < teamSize ||
    pools > 256 ||
    pools % teamSize
  )
    throw new Error("INVALID_RUNS");
  const setup = setupStream(),
    d = panels.standard;
  const rows = new Map<Old, Record<string, number>[]>(
    oldPolicies.map((k) => [k, []]),
  );
  for (let first = d.first; first < d.first + pools; first += teamSize) {
    const team = streamTeam(first, d, setup);
    for (const x of team)
      for (const policy of oldPolicies) {
        const trial = earlier(policy, x, setup),
          base = x.base.run.history;
        const { all, later, oneWindow, both, afterEleven } = streamImpact(
          x,
          d.activeWeeks,
          base,
          trial,
        ).groups;
        const group = rows.get(policy);
        assert(group);
        group.push({
          people: all.people,
          met28: all.met28,
          laterMet: later.met28,
          laterLost: later.lostMeeting,
          laterOfferLost: later.lostOffer,
          limitedMet: oneWindow.met28,
          bothMet: both.met28,
          afterElevenMet: afterEleven.met28,
          repeated: all.repeated,
          limitedRepeated: oneWindow.repeated,
          offers: sum(trial.rounds.map((r) => r.selected.length)),
          pairs: trial.completed.filter((t) => t >= 0).length / 2,
          omitted: sum(trial.rounds.map((r) => r.displaced.length)),
          minutes: 0,
        });
      }
  }
  return {
    synthetic: true,
    seed,
    ...d,
    pools,
    followUp,
    results: oldPolicies.map((policy) => {
      const group = rows.get(policy);
      assert(group && group.length === pools);
      return { policy, ...totals(group) };
    }),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(continuousControls(), null, 2));
