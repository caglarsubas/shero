import { spawn } from "node:child_process";
const children = ["dev:web", "dev:worker"].map((command) =>
  spawn("pnpm", [command], { stdio: "inherit", detached: true }),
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
for (const child of children)
  child.once("exit", (code) => {
    if (code) process.exitCode = code;
    stop();
  });
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
