// Aggregate-only wire contract. Nothing here can identify a participant,
// connection, campaign, safety case or invitation source.
export type Rate = { count: number; total: number; rate: number | null };
export type PairResults = {
  confirmed: number;
  paired: number;
  positive: number;
  disputed: number;
  one_sided: number;
  unknown: number;
  not_met: number;
  quality: Rate;
  coverage: Rate;
  lower: Rate;
  upper: Rate;
};
export type Access = {
  entrants: number;
  offer_access: Rate;
  delivered: number;
  never_offered: number;
  erased: number;
  waits_14d: number;
  censored: number;
  median_wait_hours: number | null;
  max_wait_hours: number | null;
  total_exposures: number;
  repeated: number;
  largest_share: number | null;
};
export type ModeComparison = Access & {
  mode: "text" | "voice" | "mixed" | "joined" | "skipped";
  corrections: number;
  retries: number;
  appeals: number;
};
export type Latency = {
  n: number;
  missing: number;
  on_time: number;
  p90_ms: number | null;
  successful_p90_ms: number | null;
  failed: number;
  timed_out: number;
  withdrawn: number;
  superseded: number;
  retries: number;
  pending: number;
  meets_target: boolean | null;
};
export type Metrics = {
  synthetic: true;
  as_of: string;
  minimum_group: number;
  entrants: number;
  mature: number;
  pending: number;
  reach: Rate | null;
  pairs: PairResults | null;
  access: Access;
  modes: ModeComparison[];
  voluntary: ModeComparison[];
  escalations: number;
  holds: Record<"clarify" | "fit" | "safety" | "intent", number> | null;
  reports: Latency;
  pool: {
    ready: number;
    one_or_two: number;
    three_or_more: number;
    median: number | null;
    zero_share: number | null;
    coverage: number | null;
  } | null;
  activity: {
    interviews: number;
    finished: number;
    misses: number;
    recoveries: number;
    corrections: number;
    verification_retries: number;
    appeals: number;
    proposals: number;
    delivered_pairs: number;
    expired: number;
    accepted: number;
    agreed_plans: number;
    paused: number;
    reports: number;
    cases_opened: number;
    response_median_hours: number | null;
    tickets: number;
    held: number;
  };
};
