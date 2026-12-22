import { asyncBenchmark } from "./benchmark-async";
import { clockControls } from "./benchmark-clock-controls";

const first = 130000;
const panels = ["standard", "open", "tight", "busy", "pressure"] as const;
type Panel = (typeof panels)[number];

export function sharedControls() {
  return clockControls(first);
}

// Keep independent review rules and forecasts fixed on the new pool IDs.
// Only the pressure panel also changes sample size.
export function sharedPrior(panel: Panel) {
  if (!panels.includes(panel)) throw new Error("INVALID_PANEL");
  return panel === "pressure"
    ? asyncBenchmark(panel, 1000, 131000)
    : asyncBenchmark(panel, undefined, first);
}

if (import.meta.main) {
  const panel = process.argv[2];
  const result =
    panel === undefined ? sharedControls() : sharedPrior(panel as Panel);
  console.log(JSON.stringify(result, null, 2));
}
