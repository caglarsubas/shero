import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { settings } from "./claimant-sample";
import { horizons } from "./claimant-model";
import {
  delta,
  label,
  support,
  train,
  withEvidence,
  type Row,
} from "./continuation-fit";
import {
  phase,
  possible,
  reason,
  cellKey,
  design,
  forecast,
  targets,
  validateModel,
  reasons,
  qualifies,
  evidenceReason,
  benefits,
  lowRisk,
  protects,
  type Model,
} from "./continuation-model";
import {
  stages,
  partition,
  paced,
  type Stage,
  type Block,
} from "./continuation-sample";
import { features } from "./paired-model";
import { lostNow } from "./selective-fit";
import { label as difference } from "./paired-fit";
import {
  loadModel as previous,
  forecast as oldScore,
  reason as reason26,
} from "./selective-model";
import { panels } from "./selective-panels";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";
export const chunk = 1280;
const count = (rows: Row[], where: (r: Row) => boolean) =>
  rows.filter(where).length;
export function data(k: Stage, blocks: Block[]) {
  return decisionRows(
    blocks,
    stages[k],
    paced,
    (first) => panels[partition(k, first)],
  );
}
export function decisionRows(
  blocks: Block[],
  stage: { first: number; size: number },
  allowance: (first: number) => boolean,
  conditions: (first: number) => (typeof panels)[keyof typeof panels],
) {
  assert.equal(blocks.length * teamSize, stage.size * settings.length);
  const rows: Row[] = [];
  for (const [i, b] of blocks.entries()) {
    assert.equal(b.first, stage.first + teamSize * i);
    assert.equal(b.pace, allowance(b.first));
    assert(
      Number.isSafeInteger(b.comparable) && b.comparable >= b.examples.length,
    );
    const d = conditions(b.first);
    const seen = new Set<string>();
    for (const [j, e] of b.examples.entries()) {
      assert(
        e.week >= 0 && e.week < d.activeWeeks && Number.isSafeInteger(e.week),
      );
      assert(e.pool >= 0 && e.pool < teamSize && Number.isSafeInteger(e.pool));
      assert(j === 0 || b.examples[j - 1].week <= e.week);
      const slot = [e.pool, e.week].join("/");
      assert(!seen.has(slot));
      seen.add(slot);
      const prior = b.examples.filter((x) => x.week < e.week && !x.accepted);
      assert.equal(e.history.team, prior.length);
      assert.equal(
        e.history.pool,
        prior.filter((x) => x.pool === e.pool).length,
      );
      assert.equal(
        e.history.gap,
        prior.length ? e.week - prior[prior.length - 1].week : 0,
      );
      for (const [key, value] of [
        ["pressure", d.pressure],
        ["busy", d.busy],
        ["annual", d.activeWeeks === 52],
        ["paced", b.pace],
      ] as const)
        assert.equal(e.pair.x[features.indexOf(key)], Number(value));
      for (const t of targets)
        if (!possible(e, t)) assert.equal(delta(e, t), 0);
      rows.push({
        ...e,
        team: b.first,
        key: cellKey(phase(e), e.pair.cell, d, b.pace),
      });
    }
  }
  return {
    rows,
    counts: {
      pools: blocks.length * teamSize,
      teams: blocks.length,
      comparable: sum(blocks.map((b) => b.comparable)),
      proposals: rows.length,
      earlier: count(rows, (r) => !!r.history.team),
      samePool: count(rows, (r) => !!r.history.pool),
      sameClaim: count(rows, (r) => !!r.history.claim),
      priorPolicySwaps: count(rows, (r) => r.accepted),
    },
  };
}
const round = (v: number) => Number(v.toFixed(6)) || 0;
function assess(model: Model, rows: Row[], training: Row[]) {
  const prior = previous();
  const scored = rows.map((r) => {
    const f = forecast(model.fit, r),
      old = oldScore(prior, r.pair);
    assert.equal(
      r.accepted,
      reason26("selective", old, prior.support) === "accept",
    );
    return {
      r,
      f,
      old,
      loss: +lostNow(label(r)),
      action: reason("continuation", f, model.support[r.key]),
    };
  });
  type Case = (typeof scored)[number];
  function summarize(sample: Case[]) {
    if (!sample.length) return null;
    const total = (fn: (v: Case) => number) => sum(sample.map(fn)),
      avg = (fn: (v: Case) => number) => round(total(fn) / sample.length);
    // Hold the fits fixed and cluster the paired loss differences by desk.
    function comparison(difference: (x: Case) => number) {
      const mean = total(difference) / sample.length;
      const errors = new Map<number, number>();
      for (const x of sample)
        errors.set(
          x.r.team,
          (errors.get(x.r.team) ?? 0) + difference(x) - mean,
        );
      const n = errors.size;
      return {
        delta: round(mean),
        se:
          n < 2
            ? null
            : round(
                Math.sqrt(
                  (n / (n - 1)) * sum([...errors.values()].map((v) => v * v)),
                ) / sample.length,
              ),
      };
    }
    const partner = Object.fromEntries(
      targets.map((t) => {
        const y = (x: Case) => delta(x.r, t);
        const base = count(training, (r) => delta(r, t) > 0) / training.length;
        // Compare with a training rate that already knows whether the
        // deadline is open and whether a first offer is still possible.
        const eligible = (x: Case) => {
          if (!possible(x.r, t)) return 0;
          const head = model.fit[phase(x.r)].partner[t];
          return head.win.fitPositive / head.change.fitN;
        };
        const error = (x: Case, score: number) =>
          (score - Number(y(x) > 0)) ** 2;
        return [
          t,
          {
            possible: total((x) => +possible(x.r, t)),
            gains: total((x) => +(y(x) > 0)),
            losses: total((x) => +(y(x) < 0)),
            forecastGains: round(total((x) => x.f.partner[t].gain)),
            forecastLosses: round(total((x) => x.f.partner[t].loss)),
            gainBrier: avg(
              (x) => (x.f.partner[t].gain - Number(y(x) > 0)) ** 2,
            ),
            constantBrier: avg((x) => (base - Number(y(x) > 0)) ** 2),
            eligibleBrier: avg((x) => error(x, eligible(x))),
            vsEligible: comparison(
              (x) => error(x, x.f.partner[t].gain) - error(x, eligible(x)),
            ),
            mse: avg((x) => (x.f.partner[t].difference - y(x)) ** 2),
          },
        ];
      }),
    );
    return {
      n: sample.length,
      teams: new Set(sample.map((x) => x.r.team)).size,
      partner,
      immediate: {
        losses: total((x) => x.loss),
        predicted: round(total((x) => x.f.risk)),
        brier: avg((x) => (x.f.risk - x.loss) ** 2),
        previousBrier: avg((x) => (x.old.risk - x.loss) ** 2),
        vsPrevious: comparison(
          (x) => (x.f.risk - x.loss) ** 2 - (x.old.risk - x.loss) ** 2,
        ),
      },
      paired: Object.fromEntries(
        horizons.map((h) => [
          h,
          {
            gains: total((x) => +(difference(label(x.r), h) > 0)),
            losses: total((x) => +(difference(label(x.r), h) < 0)),
            mse: avg(
              (x) =>
                (x.f.scores[h].difference - difference(label(x.r), h)) ** 2,
            ),
            previousMse: avg(
              (x) =>
                (x.old.scores[h].difference - difference(label(x.r), h)) ** 2,
            ),
          },
        ]),
      ),
      actions: Object.fromEntries(
        reasons.map((r) => [r, total((x) => +(x.action === r))]),
      ),
    };
  }
  const groups: Record<string, (x: Case) => boolean> = {
    all: () => true,
    initial: (x) => !x.r.history.team,
    after: (x) => !!x.r.history.team,
    samePool: (x) => !!x.r.history.pool,
    sameClaim: (x) => !!x.r.history.claim,
    priorAccepted: (x) => x.r.accepted,
    protects: (x) => protects(x.f),
    capped: (x) => protects(x.f) && lowRisk(x.f),
    benefits: (x) => benefits(x.f),
    qualified: (x) => qualifies(x.f),
    accepted: (x) => x.action === "accept",
  };
  for (const k of settings) groups[k] = (x) => x.r.key.startsWith(`${k}/`);
  return Object.fromEntries(
    Object.entries(groups).map(([k, p]) => [k, summarize(scored.filter(p))]),
  );
}
export function build(
  blocks: Pick<Record<Stage, Block[]>, "train" | "calibrate" | "evidence">,
) {
  const t = data("train", blocks.train),
    c = data("calibrate", blocks.calibrate),
    e = data("evidence", blocks.evidence);
  const fit = train(t.rows, c.rows);
  const model = withEvidence(fit, e.rows);
  validateModel(model);
  return { model, t, c, e };
}
export function summarize(blocks: Record<Stage, Block[]>) {
  const { model, t, c, e } = build(blocks);
  const v = data("validate", blocks.validate);
  return {
    design,
    counts: {
      train: t.counts,
      calibrate: c.counts,
      evidence: e.counts,
      validate: v.counts,
    },
    model,
    unscreened: support(e.rows),
    supported: Object.keys(model.support).filter(
      (k) => evidenceReason(model.support[k]) === "accept",
    ),
    evidence: assess(model, e.rows, t.rows),
    validation: assess(model, v.rows, t.rows),
  };
}
async function sample(k: Stage) {
  return sampleDecisions(
    k,
    stages[k],
    new URL("./continuation-sample.ts", import.meta.url),
  );
}
export async function sampleDecisions(
  k: Stage,
  d: { first: number; size: number },
  path: URL,
) {
  const n = (d.size * settings.length) / chunk;
  assert(Number.isInteger(n));
  const batches: Block[][] = [];
  for (let start = 0; start < n; start += 16) {
    batches.push(
      ...(await Promise.all(
        Array.from({ length: Math.min(n - start, 16) }, async (_, j) => {
          const i = start + j;
          const { stdout } = await promisify(execFile)(
            process.execPath,
            [
              "--import",
              "tsx",
              fileURLToPath(path),
              k,
              String(d.first + i * chunk),
              String(chunk),
            ],
            { maxBuffer: 32 * 1024 * 1024 },
          );
          return JSON.parse(stdout) as Block[];
        }),
      )),
    );
  }
  return batches.flat();
}
if (import.meta.main) {
  const train = await sample("train"),
    calibrate = await sample("calibrate"),
    evidence = await sample("evidence"),
    validate = await sample("validate");
  console.log(
    JSON.stringify(
      summarize({ train, calibrate, evidence, validate }),
      null,
      2,
    ),
  );
}
