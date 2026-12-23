import { spawn } from "node:child_process";
import { devPlan } from "./dev-plan";

const { mode, web, worker } = devPlan(process.argv.slice(2), process.env);
const route = mode === "offline" ? "offline rules" : `${mode} loopback queue`;
console.log(`Ask Shero · ${route}`);
const children = (worker ? [web, worker] : [web]).map(
  ({ command: [command, ...args], env }) =>
    spawn(command, args, { env, stdio: "inherit", detached: true }),
);
function stop() {
  for (const child of children)
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        /* child already exited */
      }
    }
}
for (const child of children) {
  child.once("error", (error) => {
    console.error(error.message);
    if (child === children[0] && mode === "private")
      console.error("Use SHERO_ASK_ENGINE=0 for an offline rehearsal.");
    process.exitCode = 1;
    stop();
  });
  child.once("exit", (code) => {
    if (code) process.exitCode = code;
    stop();
  });
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
