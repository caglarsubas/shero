"use client";

import { useId, useState } from "react";
import {
  CalendarIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "@radix-ui/react-icons";
import {
  essentialFields,
  type Fact,
} from "../../../packages/contracts/interview";
import "./memory.css";

const calendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
});
const day = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  dateStyle: "medium",
});
const time = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  timeStyle: "short",
});

// The last permitted instant is one millisecond before the exclusive
// deadline. Dates the member picks are inclusive DC calendar days.
function through(instant: string) {
  return calendar.format(Date.parse(instant) - 1);
}

// The server stores an exclusive instant. Midnight belongs to the following
// day, while a source ending partway through a day needs its DC time shown.
// An omitted date reads the saved grant. A blank edit uses the source alone.
export function effectiveDeadline(
  fact: Fact,
  purpose: "matching" | "sharing",
  date?: string,
  style: "label" | "sentence" = "label",
) {
  const grant =
    purpose === "matching"
      ? fact.use_for_matching && fact.matching_until
      : fact.share_allowed && fact.sharing_until;
  const source = fact.source_expires_at;
  const end =
    grant &&
    (date === undefined || date === through(grant)) &&
    Date.parse(grant) < Date.parse(source)
      ? grant
      : source;
  const last = through(end);
  const earlier = date && date < last;
  if (!earlier && calendar.format(Date.parse(end)) === last) {
    const cutoff = new Date(end);
    // Keep the clock, day period and zone together. The page can still
    // wrap an oversized group at extreme zoom via overflow-wrap: anywhere.
    const clock = time.format(cutoff).replace(/\s/g, "\u00a0");
    return `ends ${day.format(cutoff)} at ${clock}\u00a0DC`;
  }
  const inclusive = new Date(`${earlier ? date : last}T12:00:00Z`);
  return `${style === "sentence" ? "runs " : ""}through ${day.format(inclusive)}`;
}

export function deadlineControls(
  fact: Fact,
  today: string | undefined,
  matching: boolean,
  sharing: boolean,
  draft: { match?: string; share?: string } | undefined,
  change: (patch: { match?: string; share?: string }) => void,
) {
  const savedMatch =
    fact.use_for_matching && fact.matching_until
      ? through(fact.matching_until)
      : "";
  const savedShare =
    fact.share_allowed && fact.sharing_until ? through(fact.sharing_until) : "";
  const match = draft?.match ?? savedMatch;
  const share = draft?.share ?? savedShare;
  // Omitting untouched dates is significant. A new approval after expiry
  // needs an explicit deadline, including null for the original source end.
  const edits = {
    ...(matching &&
      (match !== savedMatch || fact.matching_expired) && {
        matching_end: match || null,
      }),
    ...(sharing &&
      (share !== savedShare || fact.sharing_expired) && {
        sharing_end: share || null,
      }),
  };
  const invalid = (value: string) =>
    !!value && (!today || value < today || value.length !== 10);
  return {
    match,
    setMatch: (match: string) => change({ match }),
    share,
    setShare: (share: string) => change({ share }),
    edits,
    matchChanged: match !== savedMatch,
    shareChanged: share !== savedShare,
    invalidMatch: matching && invalid(match),
    invalidShare: sharing && invalid(share),
  };
}

export function MemoryStatus({ fact }: { fact: Fact }) {
  const required =
    fact.strength === "requirement" ||
    essentialFields.some((field) => field === fact.field);
  return (
    <div className="memory-status small">
      {fact.matching_expired && (
        <>
          <strong>Matching ended</strong>
          {required && (
            <p>
              {fact.field === "travel_limit"
                ? "Review this limit before your search can continue."
                : "Review this detail before your search can continue."}
            </p>
          )}
        </>
      )}
      {fact.sharing_expired && <strong>Sharing ended</strong>}
      <p>Only you can see your original answer.</p>
    </div>
  );
}

type Props = {
  fact: Fact;
  today?: string;
  matching: boolean;
  sharing: boolean;
  firm: boolean;
  dates: ReturnType<typeof deadlineControls>;
};

export function MemoryDates({
  fact,
  today,
  matching,
  sharing,
  firm,
  dates,
}: Props) {
  const [open, setOpen] = useState(dates.matchChanged || dates.shareChanged);
  const id = useId();
  const required =
    firm || essentialFields.some((field) => field === fact.field);
  if (!matching && !sharing) return null;
  const week =
    today &&
    new Date(Date.parse(today) + 6 * 86400000).toISOString().slice(0, 10);
  function control(
    mode: "Matching" | "Sharing",
    value: string,
    change: (v: string) => void,
    invalid: boolean,
  ) {
    const hint = id + mode;
    return (
      <div className="memory-control">
        <label>
          {mode} end date
          <input
            type="date"
            min={today}
            value={value}
            onChange={(e) => change(e.target.value)}
            aria-describedby={hint}
            aria-invalid={invalid || undefined}
          />
        </label>
        <div className="memory-shortcuts">
          {mode === "Matching" && week && (
            <button type="button" onClick={() => change(week)}>
              7 days
            </button>
          )}
          {value && (
            <button className="text" type="button" onClick={() => change("")}>
              Use source expiry
            </button>
          )}
        </div>
        <p id={hint} className="small">
          {invalid
            ? "Choose today or a later date in DC."
            : "Leave blank to use the source expiry."}
        </p>
      </div>
    );
  }
  const editing = (matching && dates.matchChanged) || dates.shareChanged;
  return (
    <div className="memory-dates">
      <button
        type="button"
        className="memory-toggle"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${fact.label} end dates`}
        onClick={() => setOpen(!open)}
      >
        <CalendarIcon aria-hidden /> End dates{" "}
        {open ? <ChevronUpIcon aria-hidden /> : <ChevronDownIcon aria-hidden />}
      </button>
      <div id={id} hidden={!open}>
        {matching &&
          control("Matching", dates.match, dates.setMatch, dates.invalidMatch)}
        {sharing &&
          control("Sharing", dates.share, dates.setShare, dates.invalidShare)}
      </div>
      {(editing || open) && (
        <div className="memory-impact small" role="status">
          <strong>What stops then?</strong>
          {matching && !dates.invalidMatch && (
            <p>
              Matching{" "}
              {effectiveDeadline(fact, "matching", dates.match, "sentence")}.{" "}
              {required
                ? "Search pauses until you review this detail."
                : "Shero stops using this preference to look."}
            </p>
          )}
          {sharing && !dates.invalidShare && (
            <p>
              {fact.share_allowed ? (
                <>
                  Sharing{" "}
                  {effectiveDeadline(fact, "sharing", dates.share, "sentence")}.
                  Your wording leaves the portrait. Earlier views can’t be
                  recalled.
                </>
              ) : (
                <>
                  If you allow the wording, sharing{" "}
                  {effectiveDeadline(fact, "sharing", dates.share, "sentence")}.
                  Preview the wording to approve it.
                </>
              )}
            </p>
          )}
          {editing && (
            <p>
              A pending introduction may close. Save each end date separately
              under Matching or In my portrait.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
