import { prepare } from "./benchmark-adaptive";
import { evaluateStaffing } from "./benchmark-staffing";
import { cohorts } from "./downstream-cohorts";
import { n, seed } from "./simulate";

// Expensive broad comparison is independent of the new models and rules.
// Keep it reproducible without making the policy depend on a results file.
export function downstreamControls(start?: number, study = prepare()) {
  function panel(key: "standard" | "open") {
    const { pools, conditions, regime } = cohorts[key];
    const first = start ?? cohorts[key].first;
    const { results, allocations, roster } = evaluateStaffing(
      study,
      conditions,
      regime,
      first,
      pools,
      true,
    );
    return {
      first,
      pools,
      conditions,
      regime,
      allocations,
      roster,
      results: results.map((r) => ({
        policy: r.policy,
        scheduled: r.counts.budget,
        usedExtra: r.usedExtra,
        meetings: r.counts.met,
        fitPerMeeting: r.fitPerMeeting,
        laterPlacesLost: r.access.omittedLater,
        oneWindowPlacesLost: r.access.omittedOneWindow,
        met28: r.byGroup.all.met28,
        offered28: r.byGroup.all.offered28,
        gainedMeeting: r.byGroup.all.gainedMeeting,
        lostMeeting: r.byGroup.all.lostMeeting,
        lostOffer: r.byGroup.all.lostOffer,
        laterMet28: r.byGroup.later.met28,
        laterLostMeeting: r.byGroup.later.lostMeeting,
        laterLostOffer: r.byGroup.later.lostOffer,
        oneWindowMet28: r.byGroup.oneWindow.met28,
        bothMet28: r.byGroup.both.met28,
        finalIntakeMet28: r.byGroup.finalIntake.met28,
        minusFixed: r.byGroup.all.minusFixed,
      })),
    };
  }
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    standard: panel("standard"),
    open: panel("open"),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(downstreamControls(), null, 2));
