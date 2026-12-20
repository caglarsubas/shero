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

// The last permitted instant is one millisecond before the exclusive
// deadline. Dates the member picks are inclusive DC calendar days.
function through(instant: string) {
  return calendar.format(Date.parse(instant) - 1);
}
function display(date: string) {
  return day.format(new Date(`${date}T12:00:00Z`));
}

export function useDeadlines(
  fact: Fact,
  today: string | undefined,
  matching: boolean,
  sharing: boolean,
) {
  const savedMatch =
    fact.use_for_matching && fact.matching_until
      ? through(fact.matching_until)
      : "";
  const savedShare =
    fact.share_allowed && fact.sharing_until ? through(fact.sharing_until) : "";
  const [match, setMatch] = useState(savedMatch);
  const [share, setShare] = useState(savedShare);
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
    setMatch,
    share,
    setShare,
    edits,
    invalidMatch: matching && invalid(match),
    invalidShare: sharing && invalid(share),
  };
}

function ends(use: string, until: string | null, source: string) {
  return until && Date.parse(until) < Date.parse(source)
    ? `${use} through ${display(through(until))}`
    : `${use} until the source expires`;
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
      {fact.use_for_matching && (
        <strong>
          {ends("Matching", fact.matching_until, fact.source_expires_at)}
        </strong>
      )}
      {fact.share_allowed && (
        <strong>
          {ends("Sharing", fact.sharing_until, fact.source_expires_at)}
        </strong>
      )}
      <p>
        {fact.share_allowed
          ? `An introduction can show “${fact.approved_wording}”`
          : "Only you can see this answer."}{" "}
        {fact.use_for_matching
          ? "Shero checks it when looking for introductions."
          : "It stays in your private review."}
      </p>
    </div>
  );
}

type Props = {
  fact: Fact;
  today?: string;
  matching: boolean;
  sharing: boolean;
  firm: boolean;
  dates: ReturnType<typeof useDeadlines>;
};

export function MemoryDates({
  fact,
  today,
  matching,
  sharing,
  firm,
  dates,
}: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const required =
    firm || essentialFields.some((field) => field === fact.field);
  if (!matching && !sharing) return null;
  const week =
    today &&
    new Date(Date.parse(today) + 6 * 86400000).toISOString().slice(0, 10);
  const sourceLast = through(fact.source_expires_at);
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
  function preview(mode: "Matching" | "Sharing", value: string) {
    if (!value || value >= sourceLast)
      return `${mode} stops when the source expires.`;
    return `${mode} stops at the end of ${display(value)} in DC.`;
  }
  const editing = Object.keys(dates.edits).length > 0;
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
              {preview("Matching", dates.match)}{" "}
              {required
                ? "Search pauses until you review this detail."
                : "Shero stops using this preference to look."}
            </p>
          )}
          {sharing && !dates.invalidShare && (
            <p>
              {preview("Sharing", dates.share)} Your wording leaves the
              portrait. Earlier views can’t be recalled.
            </p>
          )}
          {editing && (
            <p>
              A pending introduction may close. Save to apply these changes.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
