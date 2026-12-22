import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { totals } from "./benchmark-adaptive";
import { paired } from "./benchmark-preferences";
import {
  type panelShard,
  panels,
  panelPolicies,
  scoredPolicies,
  type Policy,
  type Panel,
  type TeamRow,
} from "./continuous-panels";
import { evaluatePaths, loadPaths } from "./continuous-risk";
import { followUp } from "./continuous-trial";
import {
  minutes,
  minutesPerPair,
  matchWork,
  permutation,
  teamsPerBlock,
  type Accounting,
} from "./continuous-workload";
import { teamSize } from "./shared-types";
import { seed, sum, round } from "./simulate";

const draws = 32;
type Active = Exclude<Policy, "firstDispatch">[];
function value(r: TeamRow, policy: Policy) {
  const c = r.values[policy];
  assert(c);
  return c;
}
const measures = [
  "repeated",
  "laterRepeated",
  "limitedRepeated",
  "unrecovered",
  "accessLoss",
  "blockedMet",
  "laterMet",
  "laterLost",
  "laterOfferLost",
  "limitedLost",
  "lateRepeated",
  "afterElevenMet",
  "bothMet",
  "pairs",
  "approved",
] as const;
function outcomes(rows: TeamRow[], policy: Policy, treat?: boolean[]) {
  return totals(
    rows.map((r, i) => value(r, !treat || treat[i] ? policy : "firstDispatch")),
  );
}
function block(rows: TeamRow[], basis: Accounting, active: Active) {
  const base = rows.map((r) => r.values.firstDispatch);
  const first = rows[0].first;
  const costs = active.map((p) =>
    rows.map((r, i) => minutes(value(r, p), basis) - minutes(base[i], basis)),
  );
  const baseline = sum(base.map((x) => minutes(x, basis)));
  const full = active.map((p) => outcomes(rows, p));
  const reference = totals(base);
  const replications = Array.from({ length: draws }, (_, rep) => {
    const order = permutation(first, rep);
    const { selected, target, upper } = matchWork(costs, order);
    const result = active.map((policy, i) => {
      const counts = outcomes(rows, policy, selected[i]);
      assert.equal(minutes(counts, basis), target + baseline);
      return { policy, counts, treated: selected[i].filter(Boolean).length };
    });
    return { result, target, upper };
  });
  const { target, upper } = replications[0];
  const summaries = active.map((policy, i) => {
    const rate = target / sum(costs[i]);
    assert(rate > 0 && rate <= 1);
    const uniform = Object.fromEntries(
      measures.map((k) => [
        k,
        reference[k] + rate * (full[i][k] - reference[k]),
      ]),
    );
    return { policy, uniform };
  });
  const result = replications.map((x) => {
    assert.equal(x.target, target);
    return x.result;
  });
  return { first, baseline, target, upper, result, summaries };
}

function matched(rows: TeamRow[], basis: Accounting, active: Active) {
  const blocks = Array.from({ length: rows.length / teamsPerBlock }, (_, i) =>
    block(
      rows.slice(i * teamsPerBlock, (i + 1) * teamsPerBlock),
      basis,
      active,
    ),
  );
  const target = sum(blocks.map((b) => b.target + b.baseline));
  const ranges = blocks.map(({ first, baseline, target, upper }) => ({
    first,
    baseline,
    target,
    upper,
  }));
  const results = active.map((policy, i) => {
    const byOrder = Array.from({ length: draws }, (_, d) =>
      totals(blocks.map((b) => b.result[d][i].counts)),
    );
    const sensitivity = Object.fromEntries(
      measures.map((k) => {
        const values = byOrder.map((x) => x[k]);
        return [
          k,
          {
            min: Math.min(...values),
            max: Math.max(...values),
            mean: round(sum(values) / draws),
            uniform: round(sum(blocks.map((b) => b.summaries[i].uniform[k]))),
          },
        ];
      }),
    );
    const treated = sum(blocks.map((b) => b.result[0][i].treated));
    const counts = byOrder[0];
    assert.equal(minutes(counts, basis), target);
    return { policy, treated, counts, sensitivity };
  });
  const compare = (
    policy: (typeof active)[number],
    reference: (typeof active)[number],
  ) => {
    const i = active.indexOf(policy),
      j = active.indexOf(reference);
    const metrics = Object.fromEntries(
      measures.map((k) => {
        const difference = blocks.map(
          (b) => b.result[0][i].counts[k] - b.result[0][j].counts[k],
        );
        const pairedBlocks = paired(
          difference.map((x) => x / (teamSize * teamsPerBlock)),
        );
        const sensitivity = Array.from({ length: draws }, (_, d) =>
          sum(
            blocks.map(
              (b) => b.result[d][i].counts[k] - b.result[d][j].counts[k],
            ),
          ),
        );
        return [
          k,
          {
            ...pairedBlocks,
            total: sum(difference),
            min: Math.min(...sensitivity),
            max: Math.max(...sensitivity),
          },
        ];
      }),
    );
    return { policy, reference, metrics };
  };
  return {
    basis,
    minutes: target,
    ranges,
    results,
    contrasts: [
      compare("adaptive", "together"),
      compare("protectedPath", "together"),
      compare("protectedPath", "balancedCap"),
      compare("trajectory", "together"),
      compare("trajectory", "singleShift"),
      compare("trajectory", "adaptive"),
      compare("trajectory", "noRepeat"),
      compare("protectedPath", "trajectory"),
      compare("openAdaptive", "unrestricted"),
      ...(active.includes("pressurePath")
        ? [
            compare("pressurePath", "trajectory"),
            compare("pressurePath", "together"),
          ]
        : []),
    ],
  };
}
export function summarizeStream(panel: Panel, rows: TeamRow[]) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_PANEL");
  const design = panels[panel];
  const policies = panelPolicies(panel),
    active = policies.filter((k) => k !== "firstDispatch");
  assert.equal(rows.length * teamSize, design.pools);
  assert.equal(rows.length % teamsPerBlock, 0);
  for (const [i, row] of rows.entries()) {
    assert.equal(row.first, design.first + i * teamSize);
    const base = row.values.firstDispatch;
    for (const policy of policies) {
      const v = value(row, policy);
      for (const k of [
        "people",
        "later",
        "limited",
        "both",
        "afterEleven",
        "followUpPeople",
        "followUpMature",
        "blocked",
        "outstanding",
      ] as const)
        assert.equal(v[k], base[k]);
      assert.equal(v.met28 - base.met28, v.gains - v.losses);
      assert.equal(v.laterMet - base.laterMet, v.laterGained - v.laterLost);
      assert(
        v.repeated <= v.missingPeople &&
          v.repeated + v.missingPeople <= v.missingWeeks,
      );
      assert(v.unrecovered <= v.repeated);
      assert(
        v.followUpPartialRepeated <= v.followUpRepeated &&
          v.followUpRepeated <= v.followUpMissed,
      );
      assert(v.followUpOfferLost + v.followUpOfferGained <= v.followUpMature);
      assert(
        v.followUpMeetingLost + v.followUpMeetingGained <= v.followUpMature,
      );
      assert(v.lateApprovals <= v.approved);
    }
  }
  const heads = loadPaths();
  const scored =
    panel === "stressHoldout"
      ? ([...scoredPolicies, "pressurePath"] as const)
      : scoredPolicies;
  const onPolicy = scored.map((policy) => {
    const paths = rows.flatMap((r) => r.selected[policy] ?? []);
    assert.equal(paths.length, design.pools);
    for (const [i, p] of paths.entries())
      assert.equal(p.index, design.first + i);
    const report = evaluatePaths(paths, heads);
    assert.equal(report.approvals, outcomes(rows, policy).approved);
    return { policy, ...report };
  });
  return {
    synthetic: true,
    seed,
    panel,
    ...design,
    followUp,
    teamSize,
    teamsPerBlock,
    orders: draws,
    minutesPerPair,
    onPolicy,
    raw: policies.map((policy) => ({ policy, counts: outcomes(rows, policy) })),
    outreach: matched(rows, "outreach", active),
    combined: matched(rows, "combined", active),
  };
}

export async function collectPanel(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw new Error("INVALID_PANEL");
  const { first, pools, activeWeeks } = panels[panel];
  const count = activeWeeks === 52 ? 256 : 512;
  assert.equal(pools % count, 0);
  const execute = promisify(execFile);
  const script = fileURLToPath(
    new URL("./continuous-panels.ts", import.meta.url),
  );
  return (
    await Promise.all(
      Array.from({ length: pools / count }, async (_, i) => {
        const { stdout } = await execute(
          process.execPath,
          [
            "--import",
            "tsx",
            script,
            panel,
            String(first + count * i),
            String(count),
          ],
          { maxBuffer: 32 * 1024 * 1024 },
        );
        return JSON.parse(stdout) as ReturnType<typeof panelShard>;
      }),
    )
  ).flat();
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(
    JSON.stringify(summarizeStream(panel, await collectPanel(panel)), null, 2),
  );
}
