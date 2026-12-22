import assert from "node:assert/strict";
import { loadRisk, type LossScore } from "./async-risk";
import { prepare, totals } from "./benchmark-adaptive";
import { lossLabels } from "./benchmark-async-risk";
import { loadFit } from "./benchmark-downstream";
import { paired } from "./benchmark-preferences";
import { renewalRunner } from "./benchmark-renewal";
import { sharedPanels } from "./benchmark-shared";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import { outreachAudit } from "./renewal-audit";
import { renewalWorld } from "./renewal-fixtures";
import { renewalImpact } from "./renewal-impact";
import { reviewRoster } from "./review-roster";
import { sharedReplay } from "./shared-replay";
import { loadSharedRisk, riskAccuracy } from "./shared-risk";
import { teamSize } from "./shared-types";
import { shiftImpact } from "./shift-impact";
import { seed, sum } from "./simulate";

const policies = ["old", "recalibrated"] as const;
type Policy = (typeof policies)[number];
type Panel = "confirmation" | "replication" | "scarce";
type Row = {
  forecast: Parameters<typeof riskAccuracy>[0][number];
  counts: {
    approved: number;
    coordinated: number;
    coordinatedMet: number;
    laterMet28: number;
    laterLostMeeting: number;
    laterLostOffer: number;
    bothMet28: number;
    blockedMet28: number;
    overdueDelivered: number;
    minutes: number;
    prompts: number;
    pairs: number;
  };
};

// Post-hoc transfer check. Each decision rule creates its own trajectory.
// Evaluate both forecasts on exactly those approvals, without feeding
// counterfactual losses back into either queue.
export function transferBenchmark(panel: Panel) {
  if (!["confirmation", "replication", "scarce"].includes(panel))
    throw new Error("INVALID_PANEL");
  const design = sharedPanels[panel],
    study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    arm = references(study).previous;
  const scores = { old: loadRisk(), recalibrated: loadSharedRisk() };
  const rows: Record<Policy, Row[]> = { old: [], recalibrated: [] };
  for (
    let first = design.first;
    first < design.first + design.pools;
    first += teamSize
  ) {
    const team = Array.from({ length: teamSize }, (_, i) => {
      const index = first + i,
        world = renewalWorld(index, design.regime),
        roster = reviewRoster(index, 11, design.conditions);
      const base = renewalRunner(
        index,
        world,
        roster,
        "standard",
        study,
        predict,
        fit.cut.lossMax,
        arm,
      )("firstDispatch");
      return { index, world, roster, base };
    });
    for (const policy of policies) {
      const { trials, audit, weeks } = sharedReplay(
        team,
        "together",
        design.load,
        design.pace,
        scores[policy],
        study,
        predict,
        fit.cut.lossMax,
        arm,
      );
      for (const [i, t] of trials.entries()) {
        const { world, base } = team[i],
          { arrival } = world.pool.w.tape,
          limited = world.pool.w.context.map((p) => p.constrained);
        const before = base.run.history,
          after = t.run.history;
        const contact = outreachAudit(world, t.contacts, after);
        const approved = t.contacts.filter((c) => c.confirmed && !c.withheld);
        assert.equal(approved.length, contact.offered);
        const impact = shiftImpact(arrival, limited, before, after);
        const blocked = renewalImpact(
          base.rows,
          t.rows,
          before,
          after,
          t.contacts,
        ).all;
        const cost = weeks
          .flatMap((w) =>
            w.tickets.filter((v) => v.pool === i && v.sent !== undefined),
          )
          .map((v) => v.setup + sum(v.parts.map((p) => p.finish - p.start)));
        function charge(model: Policy) {
          const path = approved.map((c, k) => scores[model](c.week, k));
          const total = (h: keyof LossScore) =>
            Math.min(1, sum(path.map((s) => s[h])));
          return {
            offer: total("offer"),
            meeting: total("meeting"),
            access: total("access"),
          };
        }
        rows[policy].push({
          forecast: {
            loss: lossLabels(arrival, limited, before, after),
            old: charge("old"),
            recalibrated: charge("recalibrated"),
          },
          counts: {
            approved: approved.length,
            coordinated: contact.coordinateOffered,
            coordinatedMet: contact.coordinateMet,
            laterMet28: impact.later.met28,
            laterLostMeeting: impact.later.lostMeeting,
            laterLostOffer: impact.later.lostOffer,
            bothMet28: impact.both.met28,
            blockedMet28: blocked.trialMet28,
            overdueDelivered: blocked.overdueDelivered,
            minutes: sum(cost),
            prompts: contact.prompts,
            pairs: after.completed.filter((w) => w >= 0).length / 2,
          },
        });
      }
      assert.equal(
        sum(rows[policy].slice(-teamSize).map((r) => r.counts.minutes)),
        audit.minutes,
      );
    }
  }
  const results = policies.map((policy) => {
    const all = rows[policy];
    const score = (minimum: number) =>
      riskAccuracy(
        all.filter((x) => x.counts.approved >= minimum).map((x) => x.forecast),
      );
    return {
      policy,
      counts: totals(all.map((x) => x.counts)),
      active: score(1),
      multiple: score(2),
    };
  });
  const delta = (read: (row: Row) => number) =>
    paired(
      Array.from({ length: design.pools / teamSize }, (_, i) => {
        const start = i * teamSize;
        return (
          sum(
            rows.recalibrated
              .slice(start, start + teamSize)
              .map((a, j) => read(a) - read(rows.old[start + j])),
          ) / teamSize
        );
      }),
    );
  return {
    synthetic: true,
    seed,
    panel,
    ...design,
    rule: "together",
    teamSize,
    results,
    recalibratedMinusOld: {
      protectedLossPools: delta((x) => x.forecast.loss.access),
      laterMet28: delta((x) => x.counts.laterMet28),
      blockedMet28: delta((x) => x.counts.blockedMet28),
      pairs: delta((x) => x.counts.pairs),
      minutes: delta((x) => x.counts.minutes),
    },
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(transferBenchmark(process.argv[2] as Panel), null, 2),
  );
