import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { seed } from "./simulate";
import { teamSize } from "./shared-types";
import { followUp } from "./continuous-trial";
import { teamsPerBlock, minutesPerPair } from "./continuous-workload";
import { exactWork, orders, deployment } from "./benchmark-proposal";
import { arms, panels, type Panel, type Row } from "./arrival-panels";
import { primary, references, identical, trio } from "./arrival-work";

const controls = arms.filter((k) => k !== primary && k !== "firstDispatch");
const design = { primary, controls: references, same: references, joint: true };
export function summarize(panel: Panel, teams: Row[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_ARRIVAL_PANEL");
  const d = panels[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(teams.length * teamSize, d.pools);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.first, d.first + i * teamSize);
    assert.deepEqual(
      t.raw.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(
      t.paced.map((r) => r.arm),
      arms,
    );
    assert.deepEqual(t.raw[0], t.paced[0]);
    assert(t.paced.every((r) => r.counts.minutes <= perTeam));
    const base = t.raw[0].counts;
    assert.equal(base.minutes + base.repeated + base.recovered, 0);
    for (const { counts: c } of [...t.raw, ...t.paced]) {
      for (const k of [
        "people",
        "later",
        "limited",
        "both",
        "outstanding",
        "blocked",
        "followUpPeople",
        "followUpMature",
      ] as const)
        assert.equal(c[k], base[k]);
      assert.equal(c.laterMet - base.laterMet, c.laterGained - c.laterLost);
      assert(c.recovered <= c.outstanding && c.unrecovered <= c.repeated);
      assert.equal(c.held, c.heldUsed + c.heldIdle);
      assert.equal(c.available, c.unused + c.minutes);
      assert(
        c.lateRecovered <= c.lateApproved &&
          c.earlyRecovered <= c.earlyApproved,
      );
      assert(
        c.earlyCases + c.lateCases <= c.overdueSent &&
          c.protectedCases <= c.timelySent,
      );
      assert(c.heldUsed <= c.minutes && c.heldIdle <= c.unused);
    }
  }
  const subset = (kind: "raw" | "paced") =>
    teams.map((t) => ({
      first: t.first,
      raw: t[kind].filter(
        (r) => r.arm === "firstDispatch" || trio.some((k) => r.arm === k),
      ),
    }));
  const paced = subset("paced");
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
        controls,
      ),
    },
    full: deployment(
      teams.map((t) => t.raw),
      primary,
      controls,
    ),
    outreach: exactWork(paced, "outreach", design),
    sameThree: identical(teams),
    variants: exactWork(
      teams.map((t) => ({ first: t.first, raw: t.paced })),
      "outreach",
      { primary, controls, same: [] },
    ),
    combined: exactWork(paced, "combined", design),
    unpaced: exactWork(subset("raw"), "outreach", design),
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_ARRIVAL_PANEL");
  const { first, pools, activeWeeks } = panels[panel];
  const size = activeWeeks === 52 ? 128 : 256;
  const script = fileURLToPath(new URL("./arrival-panels.ts", import.meta.url));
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
      return JSON.parse(stdout) as Row[];
    }),
  );
  return groups.flat();
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
