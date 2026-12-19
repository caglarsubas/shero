import type { Zone } from "../contracts/candidates";
import type {
  Again,
  Attendance,
  Choice,
  Planning,
  Quiet,
  Venue,
} from "../contracts/meetings";
import { day } from "./account";

const timeZone = "America/New_York";
const date = new Intl.DateTimeFormat("sv-SE", { timeZone });
const dcHour = new Intl.DateTimeFormat("en-US", {
  timeZone,
  hourCycle: "h23",
  hour: "2-digit",
});
const label = new Intl.DateTimeFormat("en-US", {
  timeZone,
  weekday: "short",
  month: "short",
  day: "numeric",
});
export function dcDay(now: Date) {
  return date.format(now);
}
export function meetingLabel(start: Date) {
  const hours = Number(dcHour.format(start)) === 14 ? "2–4 pm" : "6–8 pm";
  return `${label.format(start)} · ${hours} DC`;
}

// Use a fixed local hour rather than advancing a UTC appointment across DST.
// Both the selected hours and the offset sample fall after a clock change.
export function meetingWindows(now: Date): Planning["windows"] {
  const choices: Planning["windows"] = [];
  for (
    let midnight = Date.parse(dcDay(now));
    choices.length < 14;
    midnight += day
  ) {
    const weekend = [0, 6].includes(new Date(midnight).getUTCDay());
    const offset = 16 - Number(dcHour.format(midnight + 16 * 3600000));
    const start = new Date(midnight + ((weekend ? 14 : 18) + offset) * 3600000);
    if (start <= now) continue;
    choices.push({
      id: start.toISOString(),
      week: choices.length < 7 ? 1 : 2,
      label: meetingLabel(start),
    });
  }
  return choices;
}

const places = {
  central: ["Lantern Food Hall", "Linden Reading Café"],
  east: ["Orchard Market", "Eastbank Tea Room"],
  west: ["West Arch Arcade", "Juniper Bookshop"],
};

export function venuesFor(
  zone: Zone | undefined,
  quiet: Quiet | null,
  choice: Choice | null,
): Venue[] {
  if (!zone) return [];
  const [busy, calm] = places[zone];
  const first = {
    id: `${zone}-social`,
    zone,
    name: busy,
    detail: "Public indoor space with lively communal seating. No booking.",
  };
  const second = {
    id: `${zone}-quiet`,
    zone,
    name: calm,
    detail: "Quiet public seating indoors, with space to talk. No booking.",
  };
  // Never filter the other person's explicit suggestion or an agreement.
  if (quiet === "require" && choice?.venue !== first.id) return [second];
  return quiet ? [second, first] : [first, second];
}

// Only explicit, affirmative complaints produce a preview. Free text does
// not enter a provider, a profile, a partner filter or the place selector.
export function suggestsQuiet(text: string | null) {
  return (
    !!text &&
    /\b(?:place|bar|room|café|cafe|restaurant|venue|music|it) (?:was|felt) (?:too |very |really )?(?:loud|noisy)\b/i.test(
      text,
    )
  );
}

type Answer = {
  attendance: Attendance;
  met_on: string | null;
  again: Again | null;
};
// Internal measurement input only. The member projection never calls this
// classifier, including for a complete, mutually positive pair.
export function classifyMeeting(left?: Answer, right?: Answer) {
  const yes = left?.attendance === "yes",
    otherYes = right?.attendance === "yes";
  const confirmed =
    yes && otherYes && !!left.met_on && left.met_on === right.met_on;
  const disputed =
    (yes && (otherYes || right?.attendance === "no")) ||
    (otherYes && left?.attendance === "no");
  const explicit = (answer: Again | null) =>
    answer !== null && answer !== "skip";
  const paired = confirmed && explicit(left.again) && explicit(right.again);
  return {
    status: confirmed
      ? "confirmed"
      : disputed
        ? "disputed"
        : yes || otherYes
          ? "one_sided"
          : left?.attendance === "no" && right?.attendance === "no"
            ? "not_met"
            : "unknown",
    met_on: confirmed ? left.met_on : null,
    paired,
    mutual_interest: paired
      ? left.again === "yes" && right.again === "yes"
      : null,
  };
}
