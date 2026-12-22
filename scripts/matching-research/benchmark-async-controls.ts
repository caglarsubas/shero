import { clockControls } from "./benchmark-clock-controls";

// Replay the pre-outreach policies on the same histories as the asynchronous
// response study. The open roster reuses the first half of the standard panel.
export function asyncControls() {
  return clockControls(100000);
}

if (import.meta.main) console.log(JSON.stringify(asyncControls(), null, 2));
