import { world } from "./benchmark-uncertainty";
import { generateOutcomes } from "./multi-fixtures";
import notes from "./adaptive-pilot/cases.json";
import type { Regime } from "./uncertainty-fixtures";

// Selection uses different pools and different wording families from every
// training, calibration, prior benchmark and final evaluation observation.
export const cohorts = {
  selectionNormal: {
    first: 15000,
    pools: 200,
    styles: [6, 7, 8],
    regime: "correlated",
    rolling: true,
  },
  selectionStress: {
    first: 15200,
    pools: 200,
    styles: [6, 7, 8],
    regime: "stress",
    rolling: true,
  },
  rolling: {
    first: 16000,
    pools: 400,
    styles: [9, 10, 11],
    regime: "correlated",
    rolling: true,
  },
  stress: {
    first: 17000,
    pools: 200,
    styles: [9, 10, 11],
    regime: "stress",
    rolling: true,
  },
  original: {
    first: 18000,
    pools: 200,
    styles: [9, 10, 11],
    regime: "correlated",
    rolling: false,
  },
  confirmation: {
    first: 19000,
    pools: 200,
    styles: [9, 10, 11],
    regime: "correlated",
    rolling: true,
  },
} as const satisfies Record<
  string,
  {
    first: number;
    pools: number;
    styles: readonly number[];
    regime: Regime;
    rolling: boolean;
  }
>;
const catalog = new Map(notes.cases.map((c) => [c.id, c.state]));
export function adaptiveWorld(split: keyof typeof cohorts, offset: number) {
  const { first, pools, styles, regime, rolling } = cohorts[split];
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= pools)
    throw new Error("INVALID_POOL");
  const index = first + offset;
  return generateOutcomes(
    world(index, regime, 3, true, rolling),
    index,
    styles,
    catalog,
  );
}

// Reuse the held-out wording families with fresh pools for the staffing study.
export function staffingWorld(index: number, regime: Regime) {
  return generateOutcomes(
    world(index, regime, 3, true, true),
    index,
    cohorts.rolling.styles,
    catalog,
  );
}
