// Shared pool indices pair staffing sensitivity checks on the same people.
// Hold out whole pools, including every alternative trajectory and label.
export const cohorts = {
  training: { first: 24000, pools: 4000 },
  calibration: { first: 28000, pools: 1500 },
  selection: { first: 30000, pools: 800 },
  prediction: { first: 36000, pools: 1000 },
  standard: {
    first: 32000,
    pools: 400,
    conditions: "standard",
    regime: "correlated",
  },
  open: { first: 32000, pools: 200, conditions: "open", regime: "correlated" },
  tight: {
    first: 32000,
    pools: 400,
    conditions: "tight",
    regime: "correlated",
  },
  stress: {
    first: 33000,
    pools: 400,
    conditions: "standard",
    regime: "stress",
  },
  confirmation: {
    first: 34000,
    pools: 1600,
    conditions: "standard",
    regime: "correlated",
  },
} as const;
