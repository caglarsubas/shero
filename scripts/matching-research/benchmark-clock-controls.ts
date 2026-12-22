import { prepare } from "./benchmark-adaptive";
import { budgetControls } from "./benchmark-budget-controls";
import { budgetReplays } from "./benchmark-guarantee-controls";

// Keep the earlier policies independent of both recovery clocks and the
// reservation mechanism. Both rosters start at the same fresh pool ID.
export function clockControls(first = 70000) {
  const study = prepare();
  const controls = budgetControls(first, study);
  for (const panel of [controls.standard, controls.open]) {
    panel.results.push(...budgetReplays(panel, study));
    panel.allocations =
      panel.pools * panel.roster.weeklyBase.length * panel.results.length;
  }
  return controls;
}

if (import.meta.main) console.log(JSON.stringify(clockControls(), null, 2));
