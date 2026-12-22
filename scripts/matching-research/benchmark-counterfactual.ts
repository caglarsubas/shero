import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { totals } from "./benchmark-adaptive";
import { paired } from "./benchmark-preferences";
import {
  matchWork,
  minutes,
  minutesPerPair,
  permutation,
  teamsPerBlock,
  type Accounting,
} from "./continuous-workload";
import { commonTeams } from "./counterfactual-work";
import { followUp } from "./continuous-trial";
import {
  arms,
  experiments,
  focusFor,
  pacedFor,
  type Arm,
  type ArmRow,
  type Counts,
  type Panel,
  type TeamRow,
} from "./counterfactual-panels";
import { teamSize } from "./shared-types";
import { round, seed, sum } from "./simulate";

const orders = 32;
const measures = [
  "repeated",
  "unrecovered",
  "laterRepeated",
  "limitedRepeated",
  "laterMet",
  "laterOffered",
  "laterLost",
  "laterOfferLost",
  "limitedMet",
  "bothMet",
  "afterElevenMet",
  "blockedMet",
  "pairs",
  "accessLoss",
  "followUpRepeated",
] as const;
const names = [
  "together",
  "adaptive",
  "trajectory",
  "protectedPath",
  "membersOnly",
  "arrivalsOnly",
  "jointRisk",
  "openAdaptive",
] as const;

function primary(active: Arm[]) {
  return active.includes("deadlineReserve")
    ? "deadlineReserve"
    : "counterfactual";
}
const references = (active: Arm[]) =>
  primary(active) === "deadlineReserve"
    ? [...names, "counterfactual" as const]
    : names;

// The deltas on both sides refer to the very same ordinary history.
// A person can change from ordinary to lost, or gained to ordinary,
// but never from gained to lost. Comparisons run inside a single team.
export function transitions(proposed: number[], reference: number[]) {
  const diff = new Map<number, number>();
  for (const [sign, values] of [
    [1, proposed],
    [-1, reference],
  ] as const) {
    const seen = new Set<number>();
    for (const value of values) {
      const key = Math.abs(value);
      if (!Number.isSafeInteger(key) || !key || seen.has(key))
        throw new Error("INVALID_TRANSITION");
      seen.add(key);
      diff.set(key, (diff.get(key) ?? 0) + sign * Math.sign(value));
    }
  }
  let more = 0,
    less = 0;
  for (const d of diff.values()) {
    if (Math.abs(d) > 1) throw new Error("INCONSISTENT_REFERENCE");
    more += Number(d === 1);
    less += Number(d === -1);
  }
  return { more, less };
}
function compare(a: ArmRow[], b: ArmRow[]) {
  const switchers = (key: keyof ArmRow["changes"]) =>
    totals(a.map((r, i) => transitions(r.changes[key], b[i].changes[key])));
  const repeat = switchers("repeated"),
    offer = switchers("laterOffers"),
    meeting = switchers("laterMeetings");
  for (const [change, k] of [
    [repeat, "repeated"],
    [offer, "laterOffered"],
    [meeting, "laterMet"],
  ] as const)
    assert.equal(
      change.more - change.less,
      sum(a.map((r, i) => r.counts[k] - b[i].counts[k])),
    );
  return {
    newRepeated: repeat.more,
    avoidedRepeated: repeat.less,
    offersGained: offer.more,
    offersLost: offer.less,
    meetingsGained: meeting.more,
    meetingsLost: meeting.less,
  };
}
function joint(a: Counts, b: Counts) {
  return (
    a.repeated < b.repeated &&
    a.laterMet >= b.laterMet &&
    a.laterOffered >= b.laterOffered
  );
}
function ranges(values: number[]) {
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    mean: round(sum(values) / values.length),
  };
}

export function comparisonBlock(team: TeamRow[], basis: Accounting) {
  assert.equal(team.length, teamsPerBlock);
  const first = team[0].first;
  const base = team.map((x) => x.results[0]);
  const active = team[0].results.slice(1).map((x) => x.arm);
  const costs = active.map((_, i) =>
    team.map(
      (r, j) =>
        minutes(r.results[i + 1].counts, basis) -
        minutes(base[j].counts, basis),
    ),
  );
  const baseline = sum(base.map((x) => minutes(x.counts, basis)));
  const draws = Array.from({ length: orders }, (_, d) => {
    const { selected, target, upper } = matchWork(costs, permutation(first, d));
    const rows = active.map((_, i) =>
      team.map((t, j) => (selected[i][j] ? t.results[i + 1] : base[j])),
    );
    const results = rows.map((r) => {
      const counts = totals(r.map((x) => x.counts));
      assert.equal(minutes(counts, basis), baseline + target);
      return {
        counts,
        treated: r.filter((x) => x.arm !== "firstDispatch").length,
      };
    });
    const focus = rows[active.indexOf(primary(active))];
    const contrasts =
      d === 0
        ? references(active).map((k) => compare(focus, rows[active.indexOf(k)]))
        : [];
    return { target, upper, results, contrasts };
  });
  const { target, upper } = draws[0];
  assert(draws.every((x) => x.target === target));
  const expected = active.map((_, i) => {
    const fraction = target / sum(costs[i]);
    assert(fraction > 0 && fraction <= 1);
    return Object.fromEntries(
      measures.map((k) => [
        k,
        sum(
          team.map(
            (x, j) =>
              base[j].counts[k] +
              fraction * (x.results[i + 1].counts[k] - base[j].counts[k]),
          ),
        ),
      ]),
    );
  });
  return { first, baseline, target, upper, draws, expected };
}
function matched(rows: TeamRow[], basis: Accounting) {
  const blocks = Array.from({ length: rows.length / teamsPerBlock }, (_, i) =>
    comparisonBlock(
      rows.slice(i * teamsPerBlock, (i + 1) * teamsPerBlock),
      basis,
    ),
  );
  const active = rows[0].results.slice(1).map((r) => r.arm);
  const target = sum(blocks.map((b) => b.baseline + b.target));
  const samples = active.map((_, i) =>
    Array.from({ length: orders }, (_, d) => {
      const c = totals(blocks.map((b) => b.draws[d].results[i].counts));
      assert.equal(minutes(c, basis), target);
      return c;
    }),
  );
  const results = active.map((arm, i) => {
    const sensitivity = Object.fromEntries(
      measures.map((k) => [
        k,
        {
          ...ranges(samples[i].map((c) => c[k])),
          uniform: round(sum(blocks.map((b) => b.expected[i][k]))),
        },
      ]),
    );
    return {
      arm,
      treated: sum(blocks.map((b) => b.draws[0].results[i].treated)),
      counts: samples[i][0],
      sensitivity,
    };
  });
  const focus = active.indexOf(primary(active));
  const contrasts = references(active).map((reference, pos) => {
    const j = active.indexOf(reference);
    const metrics = Object.fromEntries(
      measures.map((k) => {
        const deltas = blocks.map(
          (b) =>
            b.draws[0].results[focus].counts[k] -
            b.draws[0].results[j].counts[k],
        );
        return [
          k,
          {
            total: sum(deltas),
            ...paired(deltas.map((x) => x / (teamsPerBlock * teamSize))),
            ...ranges(samples[focus].map((c, d) => c[k] - samples[j][d][k])),
          },
        ];
      }),
    );
    return {
      reference,
      switches: totals(blocks.map((b) => b.draws[0].contrasts[pos])),
      jointOrders: samples[focus].filter((c, d) => joint(c, samples[j][d]))
        .length,
      metrics,
    };
  });
  return {
    basis,
    minutes: target,
    blocks: blocks.map(({ first, baseline, target, upper }) => ({
      first,
      baseline,
      target,
      upper,
    })),
    results,
    contrasts,
  };
}
function complete(rows: TeamRow[], key: "results" | "paced") {
  const results = rows[0][key].map(({ arm }, i) => ({
    arm,
    counts: totals(rows.map((r) => r[key][i].counts)),
  }));
  const active = results.map((x) => x.arm);
  const i = active.indexOf(primary(active));
  const contrasts = results.flatMap(({ arm, counts }, j) => {
    if (i === j || !references(active).some((n) => n === arm)) return [];
    return [
      {
        reference: arm,
        joint: joint(results[i].counts, counts),
        switches: compare(
          rows.map((r) => r[key][i]),
          rows.map((r) => r[key][j]),
        ),
      },
    ];
  });
  return { results, contrasts };
}
// Stronger coverage sensitivity. Both sides turn outreach on for *the
// same teams* and otherwise keep the ordinary service. Unlike the main
// comparison, the minute target differs between pairs of policies.
function sameCoverage(rows: TeamRow[], panel: Panel, basis: Accounting) {
  const active = arms(panel),
    proposal = focusFor(panel),
    i = active.indexOf(proposal);
  const controls: Arm[] = ["together", "trajectory"];
  if (proposal === "deadlineReserve") controls.push("counterfactual");
  return controls.map((reference) => {
    const j = active.indexOf(reference),
      left: ArmRow[] = [],
      right: ArmRow[] = [];
    const deltas: number[] = [];
    let treated = 0;
    for (let start = 0; start < rows.length; start += teamsPerBlock) {
      const block = rows.slice(start, start + teamsPerBlock);
      const difference = block.map(
        (r) =>
          minutes(r.results[i].counts, basis) -
          minutes(r.results[j].counts, basis),
      );
      deltas.push(...difference);
      const included = commonTeams(difference, permutation(block[0].first, 0));
      for (const [at, r] of block.entries()) {
        left.push(r.results[included[at] ? i : 0]);
        right.push(r.results[included[at] ? j : 0]);
        treated += Number(included[at]);
      }
    }
    const proposed = totals(left.map((r) => r.counts)),
      prior = totals(right.map((r) => r.counts));
    assert.equal(minutes(proposed, basis), minutes(prior, basis));
    const support = {
      reference,
      treated,
      minDifference: Math.min(...deltas),
      maxDifference: Math.max(...deltas),
    };
    // If every team is strictly cheaper on one side, no nonempty
    // subset can be matched. Never report ordinary vs ordinary as a win.
    if (!treated || !proposed.minutes || !prior.minutes)
      return { ...support, feasible: false as const };
    return {
      ...support,
      feasible: true as const,
      minutes: minutes(proposed, basis),
      proposed,
      prior,
      joint: joint(proposed, prior),
      switches: compare(left, right),
    };
  });
}
export function summarize(panel: Panel, rows: TeamRow[]) {
  if (!Object.hasOwn(experiments, panel)) throw new Error("INVALID_PANEL");
  const d = experiments[panel],
    perTeam = 12 + 2 * d.activeWeeks;
  assert.equal(rows.length * teamSize, d.pools);
  assert.equal(rows.length % teamsPerBlock, 0);
  const expected = arms(panel);
  for (const [i, r] of rows.entries()) {
    assert.equal(r.first, d.first + i * teamSize);
    assert.deepEqual(
      r.results.map((x) => x.arm),
      expected,
    );
    assert.deepEqual(
      r.paced.map((x) => x.arm),
      pacedFor(panel),
    );
    assert(r.paced.every((x) => x.counts.minutes <= perTeam));
    assert.equal(r.results[0].counts.repeated + r.results[0].counts.minutes, 0);
  }
  return {
    synthetic: true,
    seed,
    panel,
    primaryPolicy: focusFor(panel),
    ...d,
    teamSize,
    followUp,
    orders,
    teamsPerBlock,
    minutesPerPair,
    raw: complete(rows, "results"),
    prospective: {
      perTeam,
      allowance: rows.length * perTeam,
      ...complete(rows, "paced"),
    },
    outreach: matched(rows, "outreach"),
    combined: matched(rows, "combined"),
    sameTeams: {
      outreach: sameCoverage(rows, panel, "outreach"),
      combined: sameCoverage(rows, panel, "combined"),
    },
  };
}
export async function collect(panel: Panel) {
  if (!Object.hasOwn(experiments, panel)) throw new Error("INVALID_PANEL");
  const { first, pools, activeWeeks } = experiments[panel],
    size = activeWeeks === 52 ? 256 : 512;
  assert(pools % size === 0);
  const execute = promisify(execFile);
  const script = fileURLToPath(
    new URL("./counterfactual-panels.ts", import.meta.url),
  );
  return (
    await Promise.all(
      Array.from({ length: pools / size }, async (_, i) => {
        const { stdout } = await execute(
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
        return JSON.parse(stdout) as TeamRow[];
      }),
    )
  ).flat();
}
if (import.meta.main) {
  const panel = process.argv[2] as Panel;
  console.log(JSON.stringify(summarize(panel, await collect(panel)), null, 2));
}
