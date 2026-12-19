import type {
  Access,
  Economics,
  ServiceCosts,
  ModeComparison,
  Rate,
  Latency,
  PairResults,
} from "../contracts/metrics";
import type { Again, Attendance } from "../contracts/meetings";
import { distribution } from "./latency";
import { day } from "./account";
import { classifyMeeting, dcDay } from "./meetings";

export const minimumGroup = 5;
const hour = 3600000;
export type Entrant = {
  id: string;
  first_at: Date;
  erased?: boolean;
  mode?: "text" | "voice" | "mixed" | null;
  voluntary?: "joined" | "skipped" | null;
  corrections?: number;
  retries?: number;
  appeals?: number;
};
export type Exposure = { id: string; entrant: string; at: Date };
export type Observation = {
  attendance: Attendance;
  met_on: string | null;
  answered_at: Date;
  again: Again | null;
  feedback_at: Date | null;
};
export type Meeting = {
  id: string;
  a: string;
  b: string;
  opened_at: Date;
  left: Observation | null;
  right: Observation | null;
};
export type Run = {
  id: string;
  status:
    | "success"
    | "pending"
    | "failed"
    | "timed_out"
    | "withdrawn"
    | "superseded"
    | "retry";
  ms?: number;
};
export function rate(count: number, total: number): Rate {
  return { count, total, rate: total ? count / total : null };
}

export function reportLatency(attempts: Run[]): Latency {
  const first = [...new Map(attempts.map((row) => [row.id, row])).values()];
  const count = (status: Run["status"]) =>
    first.filter((r) => r.status === status).length;
  const times = first
    .filter((r) => ["success", "failed", "timed_out"].includes(r.status))
    .map((r) =>
      r.status === "success" && r.ms !== undefined && r.ms >= 0 ? r.ms : null,
    );
  const stats = distribution(times, 60000);
  return {
    ...stats,
    failed: count("failed"),
    timed_out: count("timed_out"),
    withdrawn: count("withdrawn"),
    superseded: count("superseded"),
    retries: count("retry"),
    pending: count("pending"),
    meets_target:
      stats.n && !count("pending") ? stats.on_time * 10 >= stats.n * 9 : null,
  };
}

export function median(values: number[]) {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  return (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2;
}
function access(group: Entrant[], offers: Exposure[], now: Date): Access {
  const waits: number[] = [];
  const exposures: number[] = [];
  let censored = 0;
  let timely = 0;
  const complete = group.filter((p) => +p.first_at + 28 * day <= +now).length;
  for (const person of group) {
    if (person.erased) continue;
    const seen = offers.filter(
      (o) => o.entrant === person.id && o.at >= person.first_at && o.at <= now,
    );
    exposures.push(seen.length);
    const deadline = +person.first_at + 28 * day;
    if (deadline <= +now && seen.some((o) => +o.at < deadline)) timely++;
    if (!seen.length) censored++;
    waits.push(
      (Math.min(+now, ...seen.map((o) => +o.at)) - +person.first_at) / hour,
    );
  }
  const total = exposures.reduce((sum, n) => sum + n, 0);
  return {
    entrants: group.length,
    offer_access: rate(timely, complete),
    delivered: exposures.length - censored,
    never_offered: censored,
    erased: group.length - exposures.length,
    waits_14d: waits.filter((h) => h >= 14 * 24).length,
    censored,
    median_wait_hours: median(waits),
    max_wait_hours: waits.length ? Math.max(...waits) : null,
    total_exposures: total,
    repeated: exposures.filter((n) => n > 1).length,
    largest_share: total ? Math.max(...exposures) / total : null,
  };
}
export function modeComparison(
  entries: Entrant[],
  offers: Exposure[],
  now: Date,
  by: "mode" | "voluntary" = "mode",
): ModeComparison[] {
  const groups: ModeComparison[] = [];
  const labels =
    by === "mode"
      ? (["text", "voice", "mixed"] as const)
      : (["joined", "skipped"] as const);
  for (const mode of labels) {
    const group = entries.filter((p) => !p.erased && p[by] === mode);
    if (!group.length) continue;
    // Suppress the entire split so a hidden cell cannot be reconstructed
    // by subtracting the other modes from the overall total.
    if (group.length < minimumGroup) return [];
    const count = (key: "corrections" | "retries" | "appeals") =>
      group.reduce((sum, p) => sum + (p[key] ?? 0), 0);
    groups.push({
      mode,
      ...access(group, offers, now),
      corrections: count("corrections"),
      retries: count("retries"),
      appeals: count("appeals"),
    });
  }
  return groups.length >= 2 ? groups : [];
}

function observed(row: Observation | null, until: number) {
  if (!row || +row.answered_at > until) return undefined;
  return {
    attendance: row.attendance,
    met_on: row.met_on,
    again: row.feedback_at && +row.feedback_at <= until ? row.again : null,
  };
}
function result(pair: Meeting, until: number) {
  return classifyMeeting(
    observed(pair.left, until),
    observed(pair.right, until),
  );
}

// A pair's first jointly confirmed date is counted once, even if a later
// connection produced another meeting. Unconfirmed observations stay separate.
export function scorecard(
  entrants: Entrant[],
  exposures: Exposure[],
  connections: Meeting[],
  now: Date,
) {
  const members = new Map<string, Entrant>();
  for (const e of entrants) {
    const prior = members.get(e.id);
    if (e.first_at <= now && (!prior || e.first_at < prior.first_at))
      members.set(e.id, e);
  }
  const all = [...members.values()];
  const mature = all.filter((p) => +p.first_at + 35 * day <= +now);
  const matureIds = new Set(mature.map((p) => p.id));
  const offers = [...new Map(exposures.map((e) => [e.id, e])).values()];
  const meetings = new Map<string, Meeting>();
  // First acceptance fixes maturity even if the earliest confirmed date
  // came through a later connection between the same two people.
  const accepted = new Map<string, number>();
  for (const pair of connections) {
    if (
      pair.a === pair.b ||
      pair.opened_at > now ||
      !members.has(pair.a) ||
      !members.has(pair.b)
    )
      continue;
    const key = JSON.stringify([pair.a, pair.b].sort());
    accepted.set(key, Math.min(accepted.get(key) ?? Infinity, +pair.opened_at));
    const earlier = meetings.get(key);
    if (!earlier) {
      meetings.set(key, pair);
      continue;
    }
    const prior = result(earlier, +now),
      seen = result(pair, +now);
    // Never combine answers from different connections. Until there is a
    // confirmed date, preserve disputed and one-sided reports over silence.
    const priority = [
      "unknown",
      "not_met",
      "one_sided",
      "disputed",
      "confirmed",
    ];
    const delta =
      priority.indexOf(seen.status) - priority.indexOf(prior.status);
    if (
      delta > 0 ||
      (seen.met_on && prior.met_on && seen.met_on < prior.met_on) ||
      (delta === 0 &&
        seen.met_on === prior.met_on &&
        (pair.opened_at < earlier.opened_at ||
          (+pair.opened_at === +earlier.opened_at && pair.id < earlier.id)))
    )
      meetings.set(key, pair);
  }
  let confirmed = 0,
    paired = 0,
    positive = 0,
    one_sided = 0,
    disputed = 0,
    not_met = 0,
    unknown = 0;
  const successes = new Set<string>();
  const participants = new Set<string>();
  const matureParticipants = new Set<string>();
  let matureAccepted = 0,
    matureConfirmed = 0;
  for (const [key, pair] of meetings) {
    for (const id of [pair.a, pair.b]) {
      const entrant = members.get(id);
      if (!entrant || !matureIds.has(id) || entrant.erased) continue;
      const window = result(pair, +entrant.first_at + 35 * day);
      if (window.mutual_interest && window.met_on) {
        // Dates are stored as DC civil dates. Calendar day one is the
        // member's own readiness day. The response clock uses exact instants.
        const elapsed =
          Date.parse(window.met_on) - Date.parse(dcDay(entrant.first_at));
        if (elapsed >= 0 && elapsed < 28 * day) successes.add(id);
      }
    }
    // Pair-level reporting is cumulative and independent of member reach.
    participants.add(pair.a);
    participants.add(pair.b);
    const seen = result(pair, +now);
    if ((accepted.get(key) ?? Infinity) <= +now - 14 * day) {
      matureAccepted++;
      matureParticipants.add(pair.a);
      matureParticipants.add(pair.b);
      if (seen.status === "confirmed") matureConfirmed++;
    }
    switch (seen.status) {
      case "confirmed":
        confirmed++;
        if (seen.paired) paired++;
        if (seen.mutual_interest) positive++;
        break;
      case "one_sided":
        one_sided++;
        break;
      case "disputed":
        disputed++;
        break;
      case "not_met":
        not_met++;
        break;
      default:
        unknown++;
    }
  }
  const pairs: PairResults = {
    confirmed,
    paired,
    positive,
    one_sided,
    disputed,
    unknown,
    not_met,
    quality: rate(positive, paired),
    coverage: rate(paired, confirmed),
    lower: rate(positive, confirmed),
    upper: rate(positive + confirmed - paired, confirmed),
  };
  return {
    entrants: all.length,
    mature: mature.length,
    pending: all.length - mature.length,
    reach: rate(successes.size, mature.length),
    pairs,
    participants: participants.size,
    mature_participants: matureParticipants.size,
    accepted_pairs: accepted.size,
    conversion_14d: rate(matureConfirmed, matureAccepted),
    newly_ready: all.filter((e) => +e.first_at > +now - 7 * day).length,
    access: access(all, offers, now),
    modes: modeComparison(all, offers, now),
    voluntary: modeComparison(all, offers, now, "voluntary"),
  };
}

// Use one cash basis through the same cutoff for every outcome. Do not
// count a pending reservation twice or assign an invented rate to labor.
export function serviceEconomics(
  expenses: Economics["days"],
  providers: { day: string; cents: number }[],
  entrants: number,
  accepted: number,
  confirmed: number | null,
): Economics {
  const empty = (): ServiceCosts => ({
    acquisition_cents: 0,
    labor_minutes: 0,
    provider_cents: 0,
  });
  const daily = new Map<string, ServiceCosts>();
  const totals = empty();
  function add(day: string, row: ServiceCosts) {
    const d = daily.get(day) ?? empty();
    for (const item of [d, totals]) {
      item.acquisition_cents += row.acquisition_cents;
      item.provider_cents += row.provider_cents;
      item.labor_minutes += row.labor_minutes;
    }
    daily.set(day, d);
  }
  for (const row of expenses) add(row.day, row);
  for (const { day, cents } of providers)
    add(day, { ...empty(), provider_cents: cents });
  const cash = totals.acquisition_cents + totals.provider_cents;
  return {
    ...totals,
    days: [...daily.keys()]
      .sort()
      .reverse()
      .map((day) => ({ day, ...(daily.get(day) ?? empty()) })),
    cash_cents: cash,
    acquisition_per_entrant: entrants
      ? totals.acquisition_cents / entrants
      : null,
    cash_per_pair: accepted ? cash / accepted : null,
    cash_per_date: confirmed ? cash / confirmed : null,
  };
}
