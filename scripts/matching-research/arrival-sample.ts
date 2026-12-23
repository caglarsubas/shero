import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { loadInstrument } from "./counterfactual-model";
import { setupStream, streamTeam } from "./continuous-trial";
import { allProposals, type Example } from "./proposal-pairs";
import {
  buildRule,
  loadModel,
  loadOffsets,
  region,
  regions,
} from "./proposal-model";
import type { Rule } from "./proposal-state";
import { teamSize } from "./shared-types";

export const studies = {
  fit: { first: 310000, pools: 1920 },
  audit: { first: 313000, pools: 1920 },
} as const;
export type Study = keyof typeof studies;
export const batch = 120;
export function setting(stage: Study, id: number) {
  const group = (id - studies[stage].first) / teamSize;
  assert(
    Number.isInteger(group) &&
      group >= 0 &&
      group * teamSize < studies[stage].pools,
  );
  const g = regions[Math.floor(group / 2) % regions.length];
  return {
    regime: g,
    activeWeeks: g === "annual" || g === "annualPressure" ? 52 : 26,
    pressure: g === "pressure" || g === "annualPressure",
    busy: g === "busy" || g === "pressure" || g === "annualPressure",
    paced: group % 2 === 1,
  };
}
export type Group = { id: number; rows: Example[] };
export function pairedTeams(
  stage: Study,
  first: number,
  size: number,
  rule: Rule,
): Group[] {
  if (
    !Object.hasOwn(studies, stage) ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size % teamSize
  )
    throw new Error("INVALID_STUDY");
  setting(stage, first);
  setting(stage, first + size - teamSize);
  const setup = setupStream(),
    instrument = loadInstrument();
  const teams: Group[] = [];
  for (let id = first; id < first + size; id += teamSize) {
    const d = setting(stage, id);
    const rows = allProposals(
      streamTeam(id, d, setup),
      d,
      setup,
      instrument,
      d.paced,
      rule,
      true,
      "dynamic",
    );
    assert(
      rows.every(
        (r) =>
          r.first === id &&
          r.chosen &&
          r.allow &&
          region(r.x) === d.regime &&
          r.opened !== undefined,
      ),
    );
    teams.push({ id, rows });
  }
  return teams;
}
export async function collect(
  stage: Study,
  script: URL,
  params: string[] = [],
) {
  const { first, pools } = studies[stage];
  const run = promisify(execFile);
  return (
    await Promise.all(
      Array.from({ length: pools / batch }, async (_, j) => {
        const { stdout } = await run(
          process.execPath,
          [
            "--import",
            "tsx",
            fileURLToPath(script),
            String(first + j * batch),
            ...params,
          ],
          { maxBuffer: 32 * 1024 * 1024 },
        );
        return JSON.parse(stdout) as Group[];
      }),
    )
  ).flat();
}
if (import.meta.main) {
  const start = process.argv[2];
  if (!start)
    console.log(JSON.stringify(await collect("fit", new URL(import.meta.url))));
  else
    console.log(
      JSON.stringify(
        pairedTeams(
          "fit",
          Number(start),
          batch,
          buildRule(loadModel(), "recalibrated", loadOffsets()),
        ),
      ),
    );
}
