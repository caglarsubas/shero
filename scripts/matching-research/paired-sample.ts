import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { tolerance } from "./claimant-control";
import { panels } from "./claimant-panels";
import {
  delay,
  original,
  previews,
  settings,
  type Stage,
} from "./claimant-sample";
import { streamTeam } from "./continuous-trial";
import {
  protectedPerson,
  reference,
  type Menu,
  type Plan,
} from "./joint-allocation";
import type { DeskOpening } from "./shared-desk";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";
import { replayPolicy } from "./standby-panels";

export const stages = {
  train: { first: 460000, size: 3072 },
  calibrate: { first: 480000, size: 1536 },
  validate: { first: 500000, size: 1536 },
} as const;
export function partition(stage: Stage, first: number) {
  if (
    !Object.hasOwn(stages, stage) ||
    !Number.isSafeInteger(first) ||
    first % teamSize
  )
    throw new Error("INVALID_PAIR_BLOCK");
  const { first: start, size } = stages[stage];
  const setting = settings[Math.floor((first - start) / size)];
  if (!setting) throw new Error("OUTSIDE_PAIR_SAMPLE");
  return setting;
}
export type Alternative = { x: number[]; rank: number };
export type Contrast = { base: Alternative; other: Alternative };
export type PairRow = Contrast & {
  before: number | null;
  after: number | null;
};
export type Block = { first: number; claims: number; examples: PairRow[] };
export function comparable(a: number, b: number) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < 0 || b > a)
    throw new Error("INVALID_PAIR_ORDER");
  const high = (v: number) => v >= 20;
  return high(a) === high(b) && a - b <= tolerance + 1e-12;
}
type Change = { week: number; pool: number; index: number; plan: Plan };
export function branch(w: DeskOpening, menus: Menu[], change?: Change): Plan {
  const { before } = reference(w, menus);
  const plan: Plan = {
    method: "joint",
    menus,
    before,
    funded: before.map((p) => ({ ...p })),
  };
  if (!change || w.week !== change.week) return plan;
  assert.deepEqual(plan, change.plan);
  const { pool, index } = change;
  const m = menus.find((m) => m.pool === pool),
    caseSlot = plan.funded.find((p) => p.pool === pool);
  if (
    !m ||
    !caseSlot ||
    !index ||
    !m.partners[index] ||
    protectedPerson(m.partners[0], w.week) ||
    !comparable(m.partners[0].rank, m.partners[index].rank)
  )
    throw new Error("INVALID_PAIR_INTERVENTION");
  caseSlot.index = index;
  return plan;
}
// The baseline uses the first permitted partner of each funded claim.
// Replay each admissible contrast from the start on identical exogenous
// events. Only this opening changes. Future decisions resume the same rule.
function examples(
  first: number,
  stage: Stage,
  config: ReturnType<typeof configuration>,
): Block {
  const d = panels[partition(stage, first)],
    team = streamTeam(first, d, config.setup);
  const pace = draws("paired-fit/pace", first)(4) !== 0;
  const { observe, read } = previews();
  const run = (change?: Change) =>
    replayPolicy(team, d, "guarded", pace, config, "joint", {
      observe: change ? () => {} : observe,
      planner: (w, menus) => branch(w, menus, change),
    }).decision;
  const baseline = run();
  const block: Block = { first, claims: 0, examples: [] };
  for (const { week, joint: plan, tickets } of baseline.weeks) {
    if (!plan) continue;
    for (const { pool } of plan.funded) {
      const m = plan.menus.find((m) => m.pool === pool);
      assert(m);
      const top = m.partners[0];
      if (m.partners.length === 1 || protectedPerson(top, week)) continue;
      const id = m.claim.id,
        row = original(baseline.rows[pool].trial.rows, id, m.opened);
      const base = { x: read(week, m, 0), rank: top.rank };
      let counted = false;
      for (let index = 1; index < m.partners.length; index++) {
        const p = m.partners[index];
        if (!comparable(top.rank, p.rank)) continue;
        if (!counted) {
          counted = true;
          block.claims++;
        }
        const other = { x: read(week, m, index), rank: p.rank };
        const changed = run({ week, pool, index, plan });
        const next = changed.weeks[week];
        const schedule = (list: typeof tickets) =>
          list.map((t) => [
            t.pool,
            t.id,
            t.opened,
            t.pool === pool ? -1 : t.partner,
            t.reserve,
          ]);
        assert.deepEqual(schedule(next.tickets), schedule(tickets));
        const a = tickets.find((t) => t.pool === pool),
          b = next.tickets.find((t) => t.pool === pool);
        assert(
          a &&
            b &&
            a.sent !== undefined &&
            a.sent === b.sent &&
            a.partner === top.id &&
            b.partner === p.id,
        );
        const replacement = original(
          changed.rows[pool].trial.rows,
          id,
          m.opened,
          row.reason,
        );
        block.examples.push({
          base,
          other,
          before: delay(row, week),
          after: delay(replacement, week),
        });
      }
    }
  }
  return block;
}
export function collect(stage: Stage, first: number, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw new Error("INVALID_PAIR_SIZE");
  partition(stage, first);
  partition(stage, first + size - teamSize);
  const config = configuration();
  return Array.from({ length: size / teamSize }, (_, j) =>
    examples(first + j * teamSize, stage, config),
  );
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      collect(
        process.argv[2] as Stage,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
