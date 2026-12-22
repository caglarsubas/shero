import { prepare } from "./benchmark-adaptive";
import { budgetControls, replayGuards } from "./benchmark-budget-controls";
import { loadFit } from "./benchmark-downstream";
import { budgetGate } from "./budget-gate";
import { predictor } from "./downstream-model";
import { budgetRules, followUpRules, reviewBudget } from "./review-budget";

type Panel = ReturnType<typeof budgetControls>["standard"];

export function budgetReplays(panel: Panel, study: ReturnType<typeof prepare>) {
  const fit = loadFit(),
    predict = predictor(fit.summary.heads);
  return replayGuards(
    panel,
    study,
    [...budgetRules, ...followUpRules],
    (policy, pool) => {
      const budget = reviewBudget(policy, fit.cut.lossMax);
      return {
        gate: budgetGate(pool, study, predict, budget.decide),
        released: () => {
          const { first, second } = budget.summary();
          return first + second;
        },
      };
    },
  );
}

// The prior budget variants replay the same pools and staffing schedules as
// the broader controls. Keep all legacy policies independent of new claims.
export function guaranteeControls() {
  const study = prepare();
  const controls = budgetControls(60000, study);
  for (const panel of [controls.standard, controls.open]) {
    const extra = budgetReplays(panel, study);
    panel.results.push(...extra);
    panel.allocations +=
      panel.pools * panel.roster.weeklyBase.length * extra.length;
  }
  return controls;
}
if (import.meta.main) console.log(JSON.stringify(guaranteeControls(), null, 2));
