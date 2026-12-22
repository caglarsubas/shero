// Measure calibration after selection. The policy is frozen and each
// accepted request is removed once, including on rerouted histories.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { evaluate } from "./counterfactual-fit";
import { loadInstrument } from "./counterfactual-model";
import { pairsFor, type Example } from "./counterfactual-pairs";
import { experiments, focusFor, type Panel } from "./counterfactual-panels";
import { personalRule } from "./counterfactual-policy";
import { setupStream, streamTeam } from "./continuous-trial";
import { seed } from "./simulate";
import { teamSize } from "./shared-types";

function sample(panel: Panel, offset: number) {
  const d = experiments[panel];
  if (
    !Object.hasOwn(experiments, panel) ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset * 1024 >= d.pools
  )
    throw new Error("INVALID_TRANSFER");
  const start = d.first + offset * 1024;
  const instrument = loadInstrument(),
    setup = setupStream(),
    rows: Example[] = [];
  for (let at = start; at < start + 1024; at += teamSize) {
    const team = streamTeam(at, d, setup);
    rows.push(
      ...pairsFor(team, d, setup, () => ({
        desk: "together",
        adaptive: true,
        model: "none",
        ...personalRule(team, d, instrument, focusFor(panel)).controls,
      })),
    );
  }
  return rows;
}
export async function transfer() {
  const execute = promisify(execFile),
    script = fileURLToPath(import.meta.url);
  const { models } = loadInstrument();
  const panels = await Promise.all(
    (Object.keys(experiments) as Panel[]).map(async (panel) => {
      const d = experiments[panel];
      assert.equal(d.pools % 1024, 0);
      const rows = (
        await Promise.all(
          Array.from({ length: d.pools / 1024 }, async (_, i) => {
            const { stdout } = await execute(
              process.execPath,
              ["--import", "tsx", script, panel, String(i)],
              { maxBuffer: 32 * 1024 * 1024 },
            );
            return JSON.parse(stdout) as Example[];
          }),
        )
      ).flat();
      return {
        panel,
        policy: focusFor(panel),
        ...d,
        ...evaluate(rows, models),
      };
    }),
  );
  return { synthetic: true, seed, panels };
}
if (import.meta.main) {
  if (process.argv[2])
    console.log(
      JSON.stringify(sample(process.argv[2] as Panel, Number(process.argv[3]))),
    );
  else console.log(JSON.stringify(await transfer(), null, 2));
}
