import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { fitCounterfactual } from "./counterfactual-fit";
import {
  splits,
  shardSize,
  type Split,
  type Example,
} from "./counterfactual-pairs";

export async function collectExamples() {
  const execute = promisify(execFile);
  const script = fileURLToPath(
    new URL("./counterfactual-pairs.ts", import.meta.url),
  );
  async function collect(split: Split) {
    const { first, pools } = splits[split];
    return (
      await Promise.all(
        Array.from({ length: pools / shardSize }, async (_, i) => {
          const { stdout } = await execute(
            process.execPath,
            ["--import", "tsx", script, String(first + i * shardSize)],
            { maxBuffer: 32 * 1024 * 1024 },
          );
          return JSON.parse(stdout) as Example[];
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
  console.log(
    JSON.stringify(fitCounterfactual(await collectExamples()), null, 2),
  );
