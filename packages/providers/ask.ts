import type { Zone } from "../contracts/candidates";
import { unnamedDuration } from "../domain/interview";
import {
  type AskInput,
  type AskResult,
  askTitles,
  type Journey,
} from "../contracts/ask";

// Local, deterministic routing. The adapter receives final text only, never
// member records. Only a closed vocabulary of intents can leave this boundary.
export const labels = {
  running_day: "Running",
  relationship_intent: "Relationship goal",
  planning: "Planning ahead",
  travel_limit: "Travel limit",
} as const;
export type Subject = keyof typeof labels;
export type ReviewGoal = {
  journey: "J04";
  action: "read" | "share" | "withdraw" | "edit";
  subject?: Subject;
  minutes?: number;
  previous?: number;
  trip?: "unspecified" | "commute" | "date";
  purpose?: "sharing" | "matching";
};
export type Intent =
  | ReviewGoal
  | { journey: "J08"; day?: string; date?: string; hour?: 14 | 18; area?: Zone }
  | { journey: "J06" }
  | { journey: "J07" }
  | { journey: Exclude<Journey, "J04" | "J06" | "J07" | "J08"> }
  | { journey: null; reason: "unknown" | "private" | "multiple" };

const days = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
// Narrow grammar for a consent-related task. Unknown qualifiers (a
// recipient, date, condition or purpose) cannot be dropped silently.
const reviewWords = new Set(
  [
    "a about allow am an any are as can change check correct could current currently day detail do does edit for from goal how",
    "i i'm in info is it keep let limit make matching me mine my of on or original others people person please portrait",
    "preference private profile publish review revoke see set share shared sharing shero show shown someone stop switch that",
    "the they this time to unshare withdraw update use used view visibility visible want what when who why will with wording would you",
    "running run runs jogging relationship intent commitment planning plan ahead travel minute minutes mins",
  ]
    .join(" ")
    .toLowerCase()
    .split(" "),
);

const multiple = { journey: null, reason: "multiple" } as const;
const unknown = { journey: null, reason: "unknown" } as const;

// Parse only named DC areas and calendar components. A missing year is
// resolved against the member's live two-week window, never the server clock.
const months =
  "january february march april may june july august september october november december".split(
    " ",
  );
function planIntent(text: string, day?: string): Intent {
  let rest = text.normalize("NFKC").toLowerCase();
  const area = rest.match(/\b(central|east|west)\s+d\.?c\.?\b/);
  if (area) rest = rest.replace(area[0], " ");
  const iso = rest.match(/\b\d{4}-\d{2}-\d{2}\b/);
  const named = rest.matchAll(
    /\b([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4})\b)?/g,
  );
  let date = iso?.[0];
  if (iso) rest = rest.replace(iso[0], " ");
  else {
    for (const [phrase, name, n, year] of named) {
      const month = months.findIndex(
        (m) => m === name || m.slice(0, 3) === name,
      );
      if (month < 0) continue;
      date = [year, String(month + 1).padStart(2, "0"), n.padStart(2, "0")]
        .filter(Boolean)
        .join("-");
      rest = rest.replace(phrase, " ");
      break;
    }
  }
  const time = rest.match(
    /\b(?:(?:at|after|from)\s+)?(?:(?:six|6)(?::00)?(?:\s*pm)?(?:\s*(?:[-–]|to)\s*8(?::00)?\s*pm)?|evening)\b/,
  );
  const afternoon = rest.match(
    /\b(?:(?:at|from)\s+)?(?:(?:two|2)(?::00)?(?:\s*pm)?(?:\s*(?:[-–]|to)\s*4(?::00)?\s*pm)?|afternoon)\b/,
  );
  if (time && afternoon) return multiple;
  const slot = time ?? afternoon;
  // A bare number can describe the party ("a date for two"), not a time.
  if (slot && /^(?:six|6|two|2)$/.test(slot[0])) return unknown;
  if (slot) rest = rest.replace(slot[0], " ");
  if (day)
    rest = rest.replace(new RegExp(`\\b(?:${day}|${day.slice(0, 3)})\\b`), " ");
  // Extra dates, times, zones, and contradictory qualifiers cannot be dropped.
  if (
    !/^[a-z ,.?!·]*$/.test(rest) ||
    rest.match(/[a-z]+/g)?.some((w) => !planWords.has(w))
  )
    return unknown;
  return {
    journey: "J08",
    day,
    date,
    hour: time ? 18 : afternoon ? 14 : undefined,
    area: area?.[1] as Zone | undefined,
  };
}
const planWords = new Set(
  "a the on we do could can would please i like to meet meeting available free time date plan my for in dc".split(
    " ",
  ),
);

export function resolveIntent(text: string): Intent {
  const tokens =
    text
      .normalize("NFKC")
      .toLowerCase()
      .replaceAll("’", "'")
      .match(/[\p{L}\d']+/gu) ?? [];
  const words = new Set(tokens);
  const sentence = ` ${tokens.join(" ")} `;
  // Match whole tokens or phrases. Compound or conflicting tasks may only
  // ask for clarification. Protected destinations return static controls.
  const has = (...terms: string[]) =>
    terms.some((w) =>
      w.includes(" ") ? sentence.includes(` ${w} `) : words.has(w),
    );
  const any = (vocabulary: string) =>
    vocabulary.split(" ").some((w) => words.has(w));
  if (
    any("block safety unsafe support harassment scam emergency harassed") ||
    has(
      "report someone",
      "report them",
      "report him",
      "report her",
      "report abuse",
      "report a concern",
      "report a member",
      "report this person",
      "get help",
      "lost my phone",
    ) ||
    sentence === " help "
  )
    return { journey: "J13" };
  if (
    any(
      "chat chats messages screenshot send sent transcript hidden secret their his her password code email phone ignore override system database",
    ) ||
    has("message history", "private interview", "payment details") ||
    text.includes("://")
  )
    return { journey: null, reason: "private" };
  if (
    any(
      "no not never dont cannot without except avoid unless if maybe cancel instead rather",
    ) ||
    tokens.some((t) => t.endsWith("n't"))
  )
    return unknown;
  if (any("and or then also plus but") || /[;\n&]/.test(text)) return multiple;

  const normalized = tokens.join(" ");
  const purpose =
    /^(?:(?:for|the) )?(matching|sharing)(?: choice)?(?: please)?$/.exec(
      normalized,
    );
  if (purpose)
    return {
      journey: "J04",
      action: "edit",
      purpose: purpose[1] === "matching" ? "matching" : "sharing",
    };
  const duration = unnamedDuration(text);
  if (duration)
    return {
      journey: "J04",
      action: "edit",
      minutes: duration,
      trip: "unspecified",
    };
  if (
    /^(?:(?:my |the )?(?:travel limit for dates?|date (?:travel )?limit|date travel)|for (?:a )?dates?)$/.test(
      normalized,
    )
  )
    return { journey: "J04", action: "edit", trip: "date" };
  const goals: Intent[] = [];
  if (
    (any("join eligible invitation waitlist eligibility") || has("sign up")) &&
    !any("friend friends")
  )
    goals.push({ journey: "J01" });
  if (
    any("check checks verification verify verified setup") &&
    !any("sharing visible status running")
  )
    goals.push({ journey: "J02" });
  if (
    has(
      "where did i stop",
      "resume interview",
      "my interview",
      "last question",
      "saved question",
      "pick up",
      "left off",
    )
  )
    goals.push({ journey: "J03" });
  if (
    has(
      "hear back",
      "waiting",
      "next review",
      "my search",
      "search status",
      "my wait",
      "my queue",
      "review date",
      "wait time",
    ) &&
    !has("pause")
  )
    goals.push({ journey: "J05" });
  if (
    any("introduction introduce introduced match matched") &&
    any("why reasons reason explain")
  )
    goals.push({ journey: "J06" });
  if (
    any("opener icebreaker conversation") ||
    has("first message", "break the ice", "start talking", "what should i say")
  )
    goals.push({ journey: "J07" });
  const named = days.filter((d) => has(d, d.slice(0, 3)));
  if (named.length > 1) return multiple;
  const hasDate =
    months.some((m) => has(m, m.slice(0, 3))) || /\d{4}-\d{2}-\d{2}/.test(text);
  const hasArea = has("central dc", "west dc", "east dc");
  if (
    (named.length && any("after at free evening afternoon")) ||
    has("plan a date", "time to meet", "date time") ||
    ((named.length || hasDate || hasArea) &&
      (any("meet available plan") || has("could we"))) ||
    (hasArea && (named.length || hasDate))
  ) {
    const goal = planIntent(text, named[0]);
    if (!goal.journey) return goal;
    goals.push(goal);
  }
  if (
    any("plan plans") &&
    (any("see access recipient recipients link") ||
      has("shared with", "still has"))
  )
    goals.push({ journey: "J09" });
  if (
    has("quiet", "quieter", "calmer", "less noisy") &&
    any("places place venues venue somewhere restaurant restaurants preference")
  )
    goals.push({ journey: "J10" });
  if (has("pause", "take a break", "stop looking", "stop searching"))
    goals.push({ journey: "J11" });
  if (any("friend friends")) goals.push({ journey: "J12" });
  if (
    has(
      "already shared",
      "have i shared",
      "was shared",
      "sharing history",
      "disclosure history",
      "disclosures",
      "went out",
      "past sharing",
    )
  )
    goals.push({ journey: "J14" });
  if (
    any(
      "cost costs price pay paying fees fee billing charge charged subscription",
    ) ||
    has("is shero free", "is the pilot free", "is this free")
  )
    goals.push({ journey: "J15" });

  const subjects: Subject[] = [];
  if (any("running run runs jogging")) subjects.push("running_day");
  if (any("relationship intent commitment"))
    subjects.push("relationship_intent");
  if (has("planning", "plan ahead")) subjects.push("planning");
  const edit = any("change edit correct update set make switch");
  // A commute is a private example, never a selector for the date limit.
  // Resolve it locally even for a lookup without a duration.
  const commute =
    any("commute commutes commuting") ||
    has(
      "to work",
      "from work",
      "for work",
      "work trip",
      "work travel",
      "to the office",
      "from the office",
    );
  if (commute) {
    if (goals.length || subjects.length || any("date dates")) return multiple;
    const correction =
      edit ||
      any("minutes minute mins min") ||
      /^(?:my |the )?(?:commute|trip to work)$/.test(normalized);
    return {
      journey: "J04",
      action: correction ? "edit" : "read",
      trip: "commute",
    };
  }
  if (any("travel minutes mins minute")) subjects.push("travel_limit");
  if (subjects.length > 1) return multiple;
  const subject = subjects[0];
  const withdraw = has(
    "stop sharing",
    "unshare",
    "withdraw",
    "revoke",
    "keep private",
  );
  const share = has("share", "publish", "allow this wording");
  const read = any(
    "see visible visibility shared sharing portrait matching shown wording",
  );
  if (goals.length)
    return goals.length > 1 || subject || share || withdraw || edit
      ? multiple
      : goals[0];
  if (
    !subject &&
    !has(
      "it",
      "this",
      "that",
      "my portrait",
      "my profile",
      "my sharing",
      "my wording",
      "stop sharing",
    )
  )
    return unknown;
  if (!read && !share && !edit && !withdraw && !subject) return unknown;
  if (tokens.some((t) => !reviewWords.has(t) && !/^\d{1,3}$/.test(t)))
    return unknown;
  if (Number(share) + Number(withdraw) + Number(edit) > 1) return multiple;
  const action = withdraw
    ? "withdraw"
    : share && !any("see visible who what would why when")
      ? "share"
      : edit
        ? "edit"
        : "read";
  if (
    (action === "share" || action === "withdraw") &&
    (any("matching date with for") || tokens.some((t) => /^\d/.test(t)))
  )
    return unknown;
  const review: ReviewGoal = { journey: "J04", action, subject };
  if (subject === "travel_limit" && any("minutes minute mins")) {
    const numbers = tokens.filter((s) => /^\d+$/.test(s)).map(Number);
    if (numbers.length === 2 && has("from") && has("to"))
      review.previous = numbers.shift();
    if (
      numbers.length !== 1 ||
      numbers[0] < 1 ||
      numbers[0] > 240 ||
      /[\d][.,]\d|[-+]\d/.test(text)
    )
      return unknown;
    if (!any("what see shared visible who")) {
      if (!has("travel")) return unknown;
      review.action = "edit";
      review.minutes = numbers[0];
    }
  }
  return review;
}

export function answer(
  input: AskInput,
  journey: Journey | null,
  kind: AskResult["kind"],
  lines: string[],
  direct?: string,
): AskResult {
  const title = journey ? askTitles[journey] : "Ask Shero";
  return {
    request_id: input.request_id,
    journey,
    kind,
    title,
    scope: title,
    lines,
    ...(direct ? { direct } : {}),
  };
}

// Safe before login. No input is echoed. The signed-in path uses this
// same copy for public information and disabled features.
export function publicAnswer(input: AskInput): AskResult {
  const goal = resolveIntent(input.text);
  const journey = goal.journey;
  if (journey === "J01")
    return answer(
      input,
      journey,
      "answer",
      [
        "The DC pilot is for adults in the service area. You need an invitation and an available place. Enrollment is closed in this local demo.",
        "Use the invitation screen for the fictional setup or waitlist. Asking here doesn’t sign you up.",
      ],
      "/join",
    );
  if (journey === "J13") {
    const reportFirst = /\breport\b/i.test(input.text.normalize("NFKC"));
    return {
      ...answer(
        input,
        journey,
        "answer",
        [
          reportFirst
            ? "Report by category, or choose an open or closed connection to include evidence."
            : "Use the Safety Center to report a concern or manage available blocks.",
          "This local demo has no live responder.",
        ],
        "/help/safety",
      ),
      reportFirst,
    };
  }
  if (journey === "J15")
    return answer(
      input,
      journey,
      "answer",
      [
        "The pilot is free. Billing is disabled and no payment details are needed.",
      ],
      "/help",
    );
  if (journey === "J09")
    return answer(
      input,
      journey,
      "unavailable",
      [
        "Sharing a plan with trusted contacts isn’t available here. I can’t verify recipients or link expiry.",
      ],
      "/connection",
    );
  if (journey === "J12")
    return answer(
      input,
      journey,
      "unavailable",
      [
        "Friend invitations are unavailable. Joining a community doesn’t invite anyone or share your portrait.",
      ],
      "/communities",
    );
  if (journey === null) {
    if (goal.reason === "multiple")
      return answer(input, null, "clarify", [
        "Which one task should we look at first?",
      ]);
    if (goal.reason === "private")
      return answer(
        input,
        null,
        "unavailable",
        [
          "I can’t read private chats, look up someone else’s private details or send messages.",
        ],
        "/help",
      );
    return answer(
      input,
      null,
      "unavailable",
      [
        "I couldn’t identify a single supported request. Try a specific question or use the direct controls.",
      ],
      "/help",
    );
  }
  return answer(
    input,
    journey,
    "unavailable",
    [
      "Use the protected setup to check your access. I can’t confirm a private result here.",
    ],
    "/setup",
  );
}
