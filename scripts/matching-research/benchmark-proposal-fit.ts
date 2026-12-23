import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fit as fitProposals } from "./proposal-fit";
import { chunk, stages, type Example, type Stage } from "./proposal-pairs";

export async function collect(
  stage: Stage,
  script: URL,
  groupSize: number,
  params: string[] = [],
) {
  const run = promisify(execFile);
  const { first, pools } = stages[stage];
  if (!Number.isInteger(groupSize) || groupSize <= 0 || pools % groupSize !== 0)
    throw new Error("INVALID_GROUP");
  return (
    await Promise.all(
      Array.from({ length: pools / groupSize }, async (_, i) => {
        const { stdout } = await run(
          process.execPath,
          [
            "--import",
            "tsx",
            fileURLToPath(script),
            stage,
            String(first + i * groupSize),
            String(groupSize),
            ...params,
          ],
          { maxBuffer: 32 * 1024 * 1024 },
        );
        return JSON.parse(stdout) as Example[];
      }),
    )
  ).flat();
}
if (import.meta.main) {
  const script = new URL("./proposal-pairs.ts", import.meta.url);
  const [train, calibrate, validate] = await Promise.all(
    (["train", "calibrate", "validate"] as const).map((s) =>
      collect(s, script, chunk),
    ),
  );
  console.log(
    JSON.stringify(fitProposals(train, calibrate, validate), null, 2),
  );
}
