import assert from "node:assert/strict";
import { configuration } from "./arrival-panels";
import { streamTeam } from "./continuous-trial";
import {
  protectedPerson,
  reference,
  type Menu,
  type Plan,
} from "./joint-allocation";
import { panels } from "./joint-panels";
import { names, type Observe, validateInputs } from "./proposal-state";
import type { Obligation } from "./recovery-obligations";
import type { DeskOpening } from "./shared-desk";
import { teamSize } from "./shared-types";
import { draws } from "./simulate";
import { replayPolicy } from "./standby-panels";

export const settings = [
  "standard",
  "busy",
  "pressure",
  "annual",
  "annualPressure",
] as const;
export const stages = {
  train: { first: 400000, size: 2048 },
  calibrate: { first: 412000, size: 768 },
  validate: { first: 418000, size: 768 },
} as const;
export type Stage = keyof typeof stages;
export const featureNames = [
  ...names,
  "firstRecoveryWeek",
  "higherBand",
  "flexibleReply",
  "claimMoves",
  "partnerMoves",
] as const;
export type Example = {
  x: number[];
  delay: number | null;
  alternate: boolean;
  replaceable: boolean;
};
export type Block = { first: number; examples: Example[] };

// A live claim is unique within its pool by person and opening week.
// Check the reason as well when comparing two independent histories.
export function original(
  rows: Obligation[],
  id: number,
  opened: number,
  reason?: Obligation["reason"],
) {
  const matched = rows.filter((r) => r.id === id && r.opened === opened);
  if (
    matched.length !== 1 ||
    (reason !== undefined && matched[0].reason !== reason)
  )
    throw new Error("CLAIM_MISMATCH");
  return matched[0];
}
export function delay(row: Obligation, week: number) {
  if (row.opened >= week || (row.closed !== undefined && row.closed < week))
    throw new Error("INACTIVE_CLAIM");
  if (row.status !== "offered") return null;
  if (row.closed === undefined) throw new Error("MISSING_OFFER");
  return row.closed - week;
}

// Store only screen-time features. Neither the simulator's reply tape
// nor a later outcome can be passed to the substitution rule.
export function previews() {
  const seen = new Map<string, { x: number[]; rank: number }>();
  const key = (
    w: number,
    pool: number,
    id: number,
    opened: number,
    partner: number,
  ) => [w, pool, id, opened, partner].join("/");
  const observe: Observe = (c, input, choice, selected) => {
    if (selected || !choice.allow) return;
    const { week, id, partner, opened, mover, windows } = c.proposal;
    validateInputs(input.x);
    const x = [
      ...input.x,
      +(week === opened + 1),
      +(input.legacy.rank >= 3),
      +!!(windows & (windows - 1)),
      +(mover === id),
      +(mover === partner),
    ];
    assert.equal(input.legacy.rank >= 3, choice.rank >= 20);
    const k = key(week, c.pool, id, opened, partner);
    assert(!seen.has(k));
    seen.set(k, { x, rank: choice.rank });
  };
  function read(week: number, m: Menu, index: number) {
    const p = m.partners[index];
    const record = seen.get(key(week, m.pool, m.claim.id, m.opened, p.id));
    if (!record || record.rank !== p.rank) throw new Error("MISSING_PREVIEW");
    return record.x;
  }
  return { observe, read };
}

// Randomize within a funded claim on synthetic fit teams only. Keep
// staffing, access incumbents, order and the one-contact constraint.
export function randomized(first: number, w: DeskOpening, menus: Menu[]): Plan {
  const { before } = reference(w, menus);
  const funded = before.map(({ pool }) => {
    const m = menus.find((m) => m.pool === pool);
    assert(m);
    const index = protectedPerson(m.partners[0], w.week)
      ? 0
      : draws(`claimant-training/${w.week}/${pool}`, first)(m.partners.length);
    return { pool, index };
  });
  return { method: "joint", menus, before, funded };
}
export function partition(stage: Stage, first: number) {
  if (
    !Object.hasOwn(stages, stage) ||
    !Number.isSafeInteger(first) ||
    first % teamSize
  )
    throw new Error("INVALID_TRAINING_BLOCK");
  const d = stages[stage],
    index = Math.floor((first - d.first) / d.size);
  if (!settings[index]) throw new Error("OUTSIDE_TRAINING_SAMPLE");
  return settings[index];
}
export function collect(stage: Stage, first: number, size: number) {
  const config = configuration();
  if (!Number.isSafeInteger(size) || size <= 0 || size % teamSize)
    throw new Error("INVALID_TRAINING_SIZE");
  partition(stage, first);
  partition(stage, first + size - teamSize);
  const blocks: Block[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const d = panels[partition(stage, i)],
      team = streamTeam(i, d, config.setup);
    const { observe, read } = previews();
    const pace = draws("claimant-training/pace", i)(4) !== 0;
    const { decision } = replayPolicy(
      team,
      d,
      "guarded",
      pace,
      config,
      "joint",
      { observe, planner: (w, menus) => randomized(i, w, menus) },
    );
    const examples: Example[] = [];
    for (const { week, joint } of decision.weeks) {
      if (!joint) continue;
      for (const { pool, index } of joint.funded) {
        const m = joint.menus.find((m) => m.pool === pool);
        assert(m);
        const row = original(
          decision.rows[pool].trial.rows,
          m.claim.id,
          m.opened,
        );
        const replaceable =
          m.partners.length > 1 && !protectedPerson(m.partners[0], week);
        if (index) assert(replaceable);
        examples.push({
          x: read(week, m, index),
          delay: delay(row, week),
          alternate: index > 0,
          replaceable,
        });
      }
    }
    blocks.push({ first: i, examples });
  }
  return blocks;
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
