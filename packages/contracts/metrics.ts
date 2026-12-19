import { z } from "zod";

export const serviceExpense = z
  .strictObject({
    acquisition_cents: z.int().min(0).max(25000),
    labor_minutes: z.int().min(0).max(1440),
  })
  .refine((x) => x.acquisition_cents + x.labor_minutes > 0);

// Aggregate-only wire contract. Nothing here can identify a participant,
// connection, campaign, safety case or invitation source.
export type Rate = { count: number; total: number; rate: number | null };
export type SecondDates = {
  confirmed: Rate;
  coverage: Rate;
  disputed: number;
  one_sided: number;
  unknown: number;
  not_met: number;
  pending: number;
};
export type ProposalCounts = {
  proposals: number;
  batches: number;
  resolved: number;
  expired: number;
  cancelled: number;
};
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
export type PoolCoverage = {
  ready: number;
  median: number | null;
  zero_share: number | null;
  one_or_two: number;
  three_or_more: number;
  max_pairs: number;
  coverage: number | null;
};
export type WeeklyService = {
  eligible_leads: number;
  awaiting_capacity: number;
  intake_backlog: number;
  review_backlog: number;
  newly_ready: number;
  active: number;
  pending_offer: number;
  connected: number;
  ready: number;
  staffed_seats: number;
  admitted: number;
  admitted_pool: PoolCoverage | null;
};
export type ServiceCosts = {
  acquisition_cents: number;
  provider_cents: number;
  labor_minutes: number;
};
export type Economics = ServiceCosts & {
  days: (ServiceCosts & { day: string })[];
  cash_cents: number;
  acquisition_per_entrant: number | null;
  cash_per_pair: number | null;
  cash_per_date: number | null;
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
  accepted_pairs: number;
  conversion_14d: Rate | null;
  interest_14d: Rate | null;
  second_dates: SecondDates | null;
  weekly: WeeklyService;
  economics: Economics;
  access: Access;
  modes: ModeComparison[];
  voluntary: ModeComparison[];
  escalations: number;
  holds: Record<"clarify" | "fit" | "safety" | "intent", number> | null;
  reports: Latency;
  pool: PoolCoverage | null;
  activity: ProposalCounts & {
    interviews: number;
    finished: number;
    misses: number;
    recoveries: number;
    corrections: number;
    verification_retries: number;
    appeals: number;
    delivered_pairs: number;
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
