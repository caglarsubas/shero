"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, LockClosedIcon } from "@radix-ui/react-icons";
import type {
  Fact,
  Preview,
  Profile,
} from "../../../packages/contracts/interview";
import { options } from "../../../packages/contracts/basics";
import { MatchingChoices } from "./matching-choices";
import { Next, useApp } from "./shared";
import "./essentials.css";

const items = [
  {
    field: "relationship_intent",
    label: "Relationship goal",
    answers: options.intent,
    choices: ["A committed relationship", "I don’t want commitment"],
  },
  {
    field: "availability",
    label: "Time to meet",
    answers: options.availability,
    choices: ["Weeknights", "Weekends", "Weekdays"],
  },
  {
    field: "travel_limit",
    label: "Travel limit",
    answers: options.travel,
    choices: ["10 minutes", "20 minutes", "30 minutes", "45 minutes"],
  },
] as const;
type Field = (typeof items)[number]["field"];
type Answers = Partial<Record<Field, string>>;

function status(fact: Fact) {
  if (fact.uncertain) return "Clarify";
  if (!fact.can_match) return "Private only";
  if (!fact.confirmed) return "Check answer";
  return fact.use_for_matching ? "Matching on" : "Matching off";
}

export function Essentials({
  profile,
  saved,
}: {
  profile: Profile;
  saved: (profile: Profile, sourceChanged?: boolean) => void;
}) {
  const { write, run, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [matchingRevision, setMatchingRevision] = useState<number>();
  const choosing =
    matchingRevision !== undefined &&
    matchingRevision === profile.profile_revision;
  const [choices, setChoices] = useState<Answers>({});
  const [preview, setPreview] = useState<Preview>();
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const fields = items.map((item) => ({
    ...item,
    fact: profile.review.facts.find((f) => f.field === item.field),
  }));
  const missing = fields.filter((row) => !row.fact || row.fact.uncertain);
  const approved = fields.filter(
    ({ fact }) => fact?.confirmed && fact.can_match && fact.use_for_matching,
  ).length;
  const text = missing
    .map(({ field }) => choices[field])
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    if (location.hash !== "#essentials") return;
    // A later correction remounts this panel. Only follow the shortcut once.
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    setOpen(true);
  }, []);
  const title =
    !open || choosing
      ? null
      : preview
        ? "Check your answers"
        : "Your essentials";
  useEffect(() => {
    if (!title) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [title]);
  function close() {
    setMatchingRevision(undefined);
    setOpen(false);
    setChoices({});
    setPreview(undefined);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function select(field: Field, answer?: string) {
    setChoices({ ...choices, [field]: answer });
  }
  function check() {
    run(async () => {
      const draft = await write<Preview>("me/edits/preview", {
        expected_profile_revision: profile.profile_revision,
        text,
      });
      setPreview(draft);
    });
  }
  function save(draft: Preview) {
    run(async () => {
      const result = await write<Profile>(`me/edits/${draft.edit_id}/confirm`, {
        expected_profile_revision: draft.base_profile_revision,
        fact_ids: draft.changes.map((c) => c.fact_id),
      });
      saved(result, true);
      setChoices({});
      setPreview(undefined);
    }, "Saved privately. Review each matching choice separately.");
  }

  return (
    <>
      <div className="essentials-toggle">
        {missing.length > 0 ? (
          <span>
            <strong>Still needed</strong> ·{" "}
            {missing.map((item) => item.label.toLowerCase()).join(", ")}
          </span>
        ) : (
          <span>{approved} of 3 approved for matching</span>
        )}
        <button
          type="button"
          className="text"
          disabled={busy}
          aria-expanded={open}
          aria-controls={open ? "essentials" : undefined}
          ref={trigger}
          onClick={() => {
            if (open) return close();
            setOpen(true);
          }}
        >
          {open ? "Close essentials" : "Review essentials"}
        </button>
      </div>
      {choosing && (
        <MatchingChoices
          revision={matchingRevision}
          facts={fields.flatMap(({ fact }) => (fact?.can_match ? [fact] : []))}
          saved={(result) => {
            setMatchingRevision(undefined);
            saved(result);
          }}
          cancel={() => setMatchingRevision(undefined)}
        />
      )}
      {open && !choosing && (
        <section
          className="essentials"
          id="essentials"
          aria-label="Your essentials"
        >
          <div className="kicker">
            <LockClosedIcon aria-hidden /> Only you
          </div>
          <h2 tabIndex={-1} ref={heading}>
            {title}
          </h2>
          {preview ? (
            <>
              <p className="small">
                Saving confirms these details. Matching and sharing stay off for
                them.
              </p>
              {preview.changes.map((change) => (
                <div key={change.fact_id} className="essential-answer">
                  <strong>
                    {items.find((item) => item.field === change.field)?.label}
                  </strong>
                  <p>{choices[change.field as Field]}</p>
                  <p className="small">
                    Before · {change.before ?? "No answer"}
                    <br />
                    After · {change.after}
                  </p>
                </div>
              ))}
              {preview.affected_outputs.includes("private_report") && (
                <p className="small">Your private reflection will update.</p>
              )}
              {preview.affected_outputs.includes("pending_proposal") && (
                <p>
                  This will close your pending introduction for a fresh review.
                </p>
              )}
              <Next onClick={() => save(preview)}>Save privately</Next>
              <div className="row correction-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPreview(undefined)}
                >
                  Revise answers
                </button>
                <button type="button" disabled={busy} onClick={close}>
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="small">
                {approved} of 3 approved for matching.{" "}
                {missing.length
                  ? "Choose any missing answers that fit. Leave the rest for later."
                  : "Select a detail to check its source or change permission."}
              </p>
              {missing.map(
                ({ field, label, answers, choices: captions, fact }) => (
                  <div key={field} className="essential-question">
                    <fieldset disabled={busy}>
                      <legend>{label}</legend>
                      {fact && (
                        <p className="small">
                          Your answers need clarification.
                        </p>
                      )}
                      <div className="essential-options">
                        {answers.map((answer, i) => (
                          <label key={answer}>
                            <input
                              type="radio"
                              name={field}
                              checked={choices[field] === answer}
                              onChange={() => select(field, answer)}
                            />
                            {captions[i]}
                          </label>
                        ))}
                        <button
                          type="button"
                          className="text"
                          disabled={!choices[field]}
                          aria-label={`Clear ${label.toLowerCase()}`}
                          onClick={(e) => {
                            const chosen = e.currentTarget
                              .closest("fieldset")
                              ?.querySelector<HTMLInputElement>(
                                "input:checked",
                              );
                            select(field);
                            requestAnimationFrame(() => chosen?.focus());
                          }}
                        >
                          Clear
                        </button>
                      </div>
                    </fieldset>
                  </div>
                ),
              )}
              {missing.length > 0 && (
                <>
                  <Next disabled={!text} onClick={check}>
                    Preview answers
                  </Next>
                  <p className="small">
                    Preview before saving. For a different answer, use Change a
                    detail below.
                  </p>
                </>
              )}
              {fields.map(
                ({ label, field, fact }) =>
                  fact && (
                    <a
                      key={field}
                      className="essential-source"
                      href={`#fact-${fact.fact_id}`}
                    >
                      <span>
                        <strong>{label}</strong>
                        <br />
                        {fact.value}
                      </span>
                      <span>
                        {status(fact)} <ArrowRightIcon aria-hidden />
                      </span>
                    </a>
                  ),
              )}
              {!missing.length &&
                fields.every(({ fact }) => fact?.can_match) && (
                  <button
                    className={approved === 3 ? "text" : "primary"}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setMatchingRevision(profile.profile_revision)
                    }
                  >
                    Choose matching details <ArrowRightIcon aria-hidden />
                  </button>
                )}
              {approved === 3 ? (
                <>
                  <p className="small">
                    These answers alone don’t start a search. Check your photo,
                    verification, preferences and readiness on Home.
                  </p>
                  <a className="primary" href="/home">
                    Check setup <ArrowRightIcon aria-hidden />
                  </a>
                </>
              ) : fields.some(
                  ({ fact }) => fact && !fact.uncertain && !fact.can_match,
                ) ? (
                <p className="small">
                  A private-only answer can’t be used for matching. You can keep
                  your choices and stay out of search.
                </p>
              ) : (
                <p className="small">
                  Search needs all three answers approved for matching. You can
                  keep them private and stay out of search.
                </p>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
