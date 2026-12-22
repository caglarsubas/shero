import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { fitPaths, type Paths, type Split } from "./continuous-risk";
import { shard, splits } from "./continuous-samples";

export async function collectPaths() {
  const execute = promisify(execFile);
  const script = fileURLToPath(
    new URL("./continuous-samples.ts", import.meta.url),
  );
  async function collect(name: Split) {
    const { first, pools } = splits[name];
    return (
      await Promise.all(
        Array.from({ length: pools / shard }, async (_, i) => {
          const r = await execute(
            process.execPath,
            ["--import", "tsx", script, String(first + shard * i)],
            { maxBuffer: 32 * 1024 * 1024 },
          );
          return JSON.parse(r.stdout) as Paths;
        }),
      )
    ).flat();
  }
  const [train, calibrate, validate] = await Promise.all([
    collect("train"),
    collect("calibrate"),
    collect("validate"),
  ]);
  return { train, calibrate, validate };
}
if (import.meta.main)
  console.log(JSON.stringify(fitPaths(await collectPaths()), null, 2));
