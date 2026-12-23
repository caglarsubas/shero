import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { seed } from "./simulate";
import { teamSize } from "./shared-types";
import { followUp } from "./continuous-trial";
import { teamsPerBlock, minutesPerPair } from "./continuous-workload";
import { exactWork, deployment, orders } from "./benchmark-proposal";
import { criteria, identical } from "./standby-work";
import {
  primary,
  references,
  quartet,
  arms,
  panels,
  type Panel,
  type Row,
} from "./standby-panels";

const variants = arms.filter((a) => a !== "firstDispatch" && a !== primary);
const design = {
  primary,
  controls: references,
  same: references,
  joint: true,
  ...criteria,
};

type Counts = Row["paced"][number]["counts"];
export function verifyCounts(c: Counts, base: Counts) {
  for (const name of [
    "people",
    "later",
    "limited",
    "both",
    "outstanding",
    "blocked",
    "followUpPeople",
    "followUpMature",
  ] as const)
    assert.equal(c[name], base[name]);
  assert.equal(c.minutesSent + c.minutesReviewed, c.minutes);
  assert.equal(c.laterMet - base.laterMet, c.laterGained - c.laterLost);
  assert(
    c.bothOffered <= c.limitedOffered &&
      c.bothOffered <= c.laterOffered &&
      c.bothMet <= c.bothOffered,
  );
  assert(c.recovered <= c.outstanding && c.unrecovered <= c.repeated);
  assert(
    c.limitedApproved <= c.limitedFunded &&
      c.limitedFunded <= c.limitedAffordable &&
      c.limitedAffordable <= c.limitedDemand,
  );
  assert(
    c.tuesdayRecovered <= c.tuesdayApproved &&
      c.tuesdayApproved <= c.tuesdaySent,
  );
  assert(c.finalRecovered <= c.finalApproved && c.finalApproved <= c.finalSent);
  assert(c.tuesdayRecovered + c.finalRecovered <= c.recovered);
  assert(
    c.alternativeRecovered <= c.alternativeApproved &&
      c.alternativeApproved <= c.alternativeSent &&
      c.alternativeSent <= c.alternativeSubmitted &&
      c.alternativeSubmitted <= c.alternativeTested &&
      c.alternativeTested <= c.alternativeNeeded,
  );
}

export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_STANDBY_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      ["firstDispatch", ...quartet],
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(t.raw[0], t.paced[0]);
    assert(t.paced.every((r) => r.counts.minutes <= perTeam));
    const base = t.raw[0].counts;
    assert.equal(base.minutes + base.repeated + base.recovered, 0);
    for (const { arm, counts: c } of [...t.raw, ...t.paced]) {
      verifyCounts(c, base);
      if (arm === primary || arm === "minimum") {
        assert.equal(c.limitedAffordable, c.limitedFunded);
        assert.equal(c.laterAffordable, c.laterFunded + c.jointConflict);
      }
      if (arm !== primary) assert.equal(c.optionVetoes, 0);
    }
  }
  const pared = teams.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || quartet.some((k) => k === r.arm),
    ),
  }));
  return {
    synthetic: true,
    seed,
    panel,
    ...d,
    teamSize,
    teamsPerBlock,
    followUp,
    primary,
    orders,
    minutesPerPair,
    prospective: {
      perTeam,
      allowance: perTeam * teams.length,
      ...deployment(
        teams.map((t) => t.paced),
        primary,
        variants,
        criteria,
      ),
    },
    outreach: exactWork(pared, "outreach", design),
    sameFour: identical(teams),
    variants: exactWork(
      teams.map((t) => ({ first: t.first, raw: t.paced })),
      "outreach",
      { primary, controls: variants, same: [], ...criteria },
    ),
    combined: exactWork(pared, "combined", design),
    unpaced: exactWork(teams, "outreach", design),
  };
}

export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_STANDBY_PANEL");
  return collectTeams<Row>(
    panels[panel],
    panel,
    new URL("./standby-panels.ts", import.meta.url),
  );
}
export async function collectTeams<T>(
  {
    first,
    pools,
    activeWeeks,
  }: { first: number; pools: number; activeWeeks: number },
  panel: string,
  source: URL,
) {
  const size = activeWeeks === 52 ? 128 : 256;
  const script = fileURLToPath(source);
  const run = promisify(execFile);
  const groups = await Promise.all(
    Array.from({ length: pools / size }, async (_, i) => {
      const { stdout } = await run(
        process.execPath,
        [
          "--import",
          "tsx",
          script,
          panel,
          String(first + i * size),
          String(size),
        ],
        { maxBuffer: 32 * 1024 * 1024 },
      );
      return JSON.parse(stdout) as T[];
    }),
  );
  return groups.flat();
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
