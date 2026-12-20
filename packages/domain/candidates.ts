import {
  cardSchema,
  type Card,
  type SearchSettings,
  type WindowKey,
  type Zone,
} from "../contracts/candidates";
import type { Field } from "../contracts/interview";
import type { ChangeCheck, Explanation } from "../contracts/proposals";
import type { Fixture } from "../contracts/setup";
import { labels } from "./interview";
import { runningDifference, sharedReason } from "./reasons";
import { approvedWording } from "./setup";
import { day } from "./account";

export type MatchingFact = {
  value: string;
  required: boolean;
} & ({ corrected: false } | { corrected: true; fact_id: string });
type Disclosure = { field: Field; wording: string; can_explain: boolean };
export type Presentation = {
  actor: string;
  photos: Fixture[];
  approved: Disclosure[];
  community_allowed: boolean;
};
// Kept outside Presentation. The card composer cannot see permission
// timestamps, private checks or source identifiers.
export type FactReference = {
  fact_id: string;
  revision: number;
  source_saved_at: string;
  source_expires_at: string;
  confirmed_at: string;
  matching_id: string | null;
  permitted_at: string | null;
  matching_until: string | null;
  sharing_id: string | null;
  sharing_until: string | null;
};
export type Candidate = {
  references: Partial<Record<Field, FactReference>>;
  id: string;
  actor: string;
  revision: number;
  waiting_since: Date;
  reconfirmed_at: Date;
  settings: SearchSettings;
  facts: Partial<Record<Field, MatchingFact>>;
  presentation: Presentation;
  community_matching: boolean;
};

type Result = {
  eligible: boolean;
  code: string;
  cards: [Card, Card] | null;
  used: [ChangeCheck[], ChangeCheck[]];
  checked?: [Field[], Field[]];
};
const denied = (code: string): Result => ({
  eligible: false,
  code,
  cards: null,
  used: [[], []],
});

const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const partHours: Record<string, number> = {
  morning: 9,
  afternoon: 14,
  evening: 18,
  late: 20,
};
const dcClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  hour: "2-digit",
});

function compatibleWindow(value: string, key: WindowKey) {
  const [name, period] = key.split("_");
  const weekend = name === "sat" || name === "sun";
  const evening = period === "evening" || period === "late";
  const availability = value.toLowerCase().replace(/s$/, "");
  if (availability === "weeknight") return !weekend && evening;
  if (availability === "weekday") return !weekend;
  if (availability === "weekday evening") return !weekend && evening;
  if (availability === "weekend") return weekend;
  if (availability === "evening") return evening;
  if (/^within (?:the next )?(?:two week|14 day)$/.test(availability))
    return true;
  if (
    !/^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?: morning| afternoon| evening)?$/.test(
      availability,
    )
  )
    return false;
  const [, when] = availability.split(" ");
  return (
    availability.startsWith(name) &&
    (!when || (when === "evening" ? evening : period === when))
  );
}

const dcCalendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
});
export function dcCalendarDay(instant: Date) {
  return dcCalendar.format(instant);
}

export type Interval = { start: number; end: number };

// All windows are weekly and in DC, after 9am. Local noon on each date
// determines the correct offset even across the March and November changes.
// Include the preceding UTC date because an evening may cross UTC midnight.
export function intervals(
  settings: SearchSettings,
  availability: string,
  now: Date,
): Interval[] {
  const result: Interval[] = [];
  const begin = now.getTime(),
    end = begin + 14 * day;
  const first = Math.floor(begin / day) * day;
  const choices = settings.windows.filter((key) =>
    compatibleWindow(availability, key),
  );
  for (let date = first - day; date < end; date += day) {
    // date labels the local calendar day, before applying its DC offset.
    // A final weekly choice expires at its end, not seven days later.
    if (
      settings.windows_through &&
      new Date(date).toISOString().slice(0, 10) > settings.windows_through
    )
      break;
    const dow = weekday[new Date(date).getUTCDay()];
    for (const key of choices) {
      const [name, part] = key.split("_");
      if (name !== dow) continue;
      const offsetHours = 16 - Number(dcClock.format(date + 16 * 3600000));
      const start = date + (offsetHours + partHours[part]) * 3600000;
      const stop = start + 2 * 3600000;
      if (start < end && stop > begin)
        result.push({
          start: Math.max(begin, start),
          end: Math.min(end, stop),
        });
    }
  }
  return result;
}

export function overlaps(left: Interval[], right: Interval[]) {
  return left.some((a) =>
    right.some((b) => Math.max(a.start, b.start) < Math.min(a.end, b.end)),
  );
}

export function sharedWindow(a: Candidate, b: Candidate, now: Date) {
  const available = (m: Candidate) =>
    intervals(m.settings, m.facts.availability?.value ?? "", now);
  return overlaps(available(a), available(b));
}

function travel(from: Zone, to: Zone, value: string | undefined) {
  const limit = /^(\d{1,3}) minutes$/.exec(value ?? "");
  // Fixed synthetic journey times between broad areas, no GPS or address.
  const cost =
    from === to ? 10 : from === "central" || to === "central" ? 20 : 35;
  return !!limit && Number(limit[1]) >= cost && Number(limit[1]) <= 240;
}

type Approved = { availability?: string; travel_limit?: string };

// Null means there is no current grant to compare this dimension. An empty
// set means it was checked and none of the selected options fits.
export function fittingChoices(
  settings: SearchSettings,
  { availability, travel_limit }: Approved,
  now: Date,
) {
  return {
    zones: travel_limit
      ? settings.zones.filter((zone) =>
          travel(settings.home_zone, zone, travel_limit),
        )
      : null,
    windows: availability
      ? settings.windows.filter(
          (key) =>
            intervals({ ...settings, windows: [key] }, availability, now)
              .length > 0,
        )
      : null,
  };
}

// Passing these checks says nothing about other people or introduction timing.
export function searchConflicts(
  settings: SearchSettings | null,
  approved: Approved,
  now: Date,
) {
  const issues: ("time" | "area")[] = [];
  const fit = settings && fittingChoices(settings, approved, now);
  if (fit?.windows?.length === 0) issues.push("time");
  if (fit?.zones?.length === 0) issues.push("area");
  return issues;
}

function accepts(a: Candidate, b: Candidate) {
  const { min_age, max_age, partners } = a.settings;
  return (
    b.settings.age >= min_age &&
    b.settings.age <= max_age &&
    partners.includes(b.settings.gender)
  );
}

function requirements(a: Candidate, b: Candidate, checked: Set<Field>) {
  for (const [key, item] of Object.entries(a.facts)) {
    if (!item.required) continue;
    const field = key as Field;
    // These mandatory fields are evaluated independently below.
    if (["availability", "travel_limit", "relationship_intent"].includes(field))
      continue;
    if (field === "boundary") {
      if (item.value !== "Non-smoker" || b.settings.smokes !== "no")
        return false;
    } else {
      if (
        ![
          "marriage",
          "children",
          "exclusivity",
          "running_day",
          "planning",
        ].includes(field)
      )
        return false;
      if (b.facts[field]?.value !== item.value) return false;
    }
    checked.add(field);
  }
  return true;
}

// No raw values, requirements, hours, zones, report, or contact details may
// reach this writer. Both matching and disclosure are needed for a reason.
function compose(
  viewer: Presentation,
  subject: Presentation,
  showCommunity: boolean,
  communitySignal: boolean,
): Card | null {
  const reasons: string[] = [];
  const common = (field: Field) => {
    const get = (p: Presentation) =>
      p.approved
        .find((f) => f.field === field && f.can_explain)
        ?.wording.replace(/\.$/, "");
    const first = get(viewer),
      second = get(subject);
    return first && first === second ? first : null;
  };
  const activity = common("running_day");
  for (const field of [
    "relationship_intent",
    "planning",
    "running_day",
  ] as const) {
    const wording = field === "running_day" ? activity : common(field);
    const reason = wording && sharedReason(field, wording);
    if (reason) reasons.push(reason);
  }
  if (!reasons.length) return null;
  const portrait = subject.approved.map((x) => x.wording);
  if (showCommunity) {
    portrait.push(approvedWording);
    if (communitySignal)
      reasons.push(
        "You both chose to share District Walks as a common interest.",
      );
  }
  const different =
    !activity &&
    [viewer, subject].every((p) =>
      p.approved.some((f) => f.field === "running_day" && f.can_explain),
    );
  const difference = different ? runningDifference : null;
  return cardSchema.parse({
    actor: subject.actor,
    photos: subject.photos,
    portrait,
    reasons: reasons.slice(0, 2),
    difference,
  });
}

// Called only after every reciprocal check passed. A current check cannot
// establish why this pair was selected or what a previous value would do.
function attribution(member: Candidate, checked: Set<Field>) {
  const used: ChangeCheck[] = [];
  for (const field of checked) {
    const fact = member.facts[field];
    if (!fact?.corrected) continue;
    const source = { fact_id: fact.fact_id, label: labels[field] };
    if (field === "travel_limit")
      used.push({
        ...source,
        summary: `We checked your updated travel limit of ${fact.value}.`,
        result:
          "At least one meeting area fits your limit using the demo travel times.",
      });
    else if (field === "availability")
      used.push({
        ...source,
        summary: "We checked your updated availability.",
        result:
          "There’s a possible time in the next 14 days. You still choose when to meet.",
      });
    else if (field === "relationship_intent")
      used.push({
        ...source,
        summary: "We checked your updated relationship goal.",
        result: "Your search still requires a committed relationship.",
      });
    else if (fact.required)
      used.push({
        ...source,
        summary: "We checked a requirement you updated.",
        result: "We kept this as a firm requirement for this introduction.",
      });
  }
  return used;
}

export function evaluatePair(a: Candidate, b: Candidate, now: Date): Result {
  if (
    a.id === b.id ||
    [a, b].some(
      (m) => +m.reconfirmed_at > +now || +now - +m.reconfirmed_at >= 7 * day,
    )
  )
    return denied("NOT_READY");
  if (!accepts(a, b) || !accepts(b, a)) return denied("RECIPROCAL_HOLD");
  if (
    [a, b].some(
      (m) => m.facts.relationship_intent?.value !== "A committed relationship",
    )
  )
    return denied("INTENT_HOLD");
  // Record each member's own requirements separately. Even the order of
  // one person's links must be independent of the other's private filters.
  const checkedA = new Set<Field>([
    "relationship_intent",
    "travel_limit",
    "availability",
  ]);
  const checkedB = new Set(checkedA);
  if (!requirements(a, b, checkedA) || !requirements(b, a, checkedB))
    return denied("REQUIREMENT_HOLD");
  if (
    !a.settings.zones.some(
      (zone) =>
        b.settings.zones.includes(zone) &&
        travel(a.settings.home_zone, zone, a.facts.travel_limit?.value) &&
        travel(b.settings.home_zone, zone, b.facts.travel_limit?.value),
    )
  )
    return denied("TRAVEL_HOLD");
  if (!sharedWindow(a, b, now)) return denied("SCHEDULE_HOLD");
  const show =
    a.presentation.community_allowed && b.presentation.community_allowed;
  const signal = a.community_matching && b.community_matching;
  const left = compose(a.presentation, b.presentation, show, signal);
  const right = compose(b.presentation, a.presentation, show, signal);
  return {
    eligible: true,
    code: left && right ? "ELIGIBLE" : "NO_SHARED_REASON",
    cards: left && right ? [left, right] : null,
    used: [attribution(a, checkedA), attribution(b, checkedB)],
    checked: [Array.from(checkedA), Array.from(checkedB)],
  };
}

// The only inputs are the shared reasons that survived both grants and the
// fact of a successful reciprocal check. Never interpolate private criteria.
export function explainApprovedCard(card: Card): Explanation[] {
  const result: Explanation[] = [];
  const intent = sharedReason(
    "relationship_intent",
    "I’m looking for a committed relationship",
  );
  if (intent && card.reasons.includes(intent))
    result.push({ title: "Shared direction", detail: intent });
  const routines = card.reasons.filter((reason) => reason !== intent);
  if (routines.length)
    result.push({ title: "Everyday fit", detail: routines.join(" ") });
  if (card.difference)
    result.push({ title: "Something to explore", detail: card.difference });
  else if (card.reasons.includes("You both like to plan ahead."))
    result.push({
      title: "Something to explore",
      detail: "How much of an evening would you each like to leave open?",
    });
  else if (intent && card.reasons.includes(intent))
    result.push({
      title: "Something to explore",
      detail:
        "What does commitment look like for each of you in an ordinary week?",
    });
  result.push(
    {
      title: "Practicality",
      detail:
        "A meeting area and a time work for both of you. Your exact choices stay private.",
    },
    {
      title: "Why now",
      detail:
        "You both confirmed you’re open to meeting and have time in the next 14 days.",
    },
  );
  return result;
}
