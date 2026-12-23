import { spawn } from "node:child_process";
const web = process.argv.includes("--isolated")
  ? ["python3", "-B", "scripts/ask_isolated.py"]
  : ["pnpm", "dev:web"];
const children = [web, ["pnpm", "dev:worker"]].map(([command, ...args]) =>
  spawn(command, args, { stdio: "inherit", detached: true }),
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
