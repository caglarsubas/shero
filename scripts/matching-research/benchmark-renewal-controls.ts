import { clockControls } from "./benchmark-clock-controls";

// Replay the existing policies without outreach on the new histories.
// The open roster shares the first 200 pools with the standard roster.
export function renewalControls() {
  return clockControls(83000);
}

if (import.meta.main) console.log(JSON.stringify(renewalControls(), null, 2));
