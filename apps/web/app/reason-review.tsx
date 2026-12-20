"use client";

import { useEffect, useRef, useState } from "react";
import type { Fact, Profile } from "../../../packages/contracts/interview";
import {
  reasonChoice,
  runningDifference,
} from "../../../packages/domain/reasons";
import { useCurrent } from "./introductions";
import { Next, useApp } from "./shared";
import "./reason-review.css";

type Step = {
  id: string;
  revision: number;
  stage: "preview" | "approved" | "stopped";
};

const label = (f: Fact) =>
  f.field === "relationship_intent" ? "goal" : f.label.toLowerCase();

export function ReasonReview({ initial }: { initial: Profile }) {
  const { run, write, busy } = useApp();
  const { value, change, fallback } = useCurrent(initial, "me/profile");
  const [step, setStep] = useState<Step>();
  const title = useRef<HTMLHeadingElement>(null);
  const previous = useRef<string>(null);
  const revision = value.profile_revision;
  const choices = value.review.facts.flatMap((fact) => {
    const choice = reasonChoice(fact);
    return choice ? [{ fact, ...choice }] : [];
  });
  const selected = step && choices.find((x) => x.fact.fact_id === step.id);
  const stale = !!step && (step.revision !== revision || !selected);
  const preview = step?.stage === "preview" && !stale && selected;
  const heading = stale
    ? "Check your choices again"
    : preview
      ? "Check this wording"
      : step?.stage === "approved"
        ? "Sharing approved"
        : step?.stage === "stopped"
          ? "Sharing stopped"
          : "A reason to introduce you";

  useEffect(() => {
    if (fallback || busy) return;
    const restore =
      !step && previous.current
        ? document.getElementById(previous.current)
        : null;
    previous.current = null;
    if (stale || !restore) title.current?.focus();
    else restore.focus();
  }, [stale, step, busy, fallback]);

  function decide(fact: Fact, wording: string | null) {
    run(async () => {
      // If a response was lost, read the current choices once. Never retry
      // a disclosure automatically or infer success from the button tap.
      const request = {
        fact_id: fact.fact_id,
        expected_profile_revision: revision,
      };
      await change(async () => {
        const result = wording
          ? await write<Profile>("me/profile/sharing", {
              ...request,
              approved_wording: wording,
            })
          : await write<Profile>("me/permissions/revoke", {
              ...request,
              purpose: "sharing",
            });
        const saved = result.review.facts.find(
          (f) => f.fact_id === fact.fact_id,
        );
        setStep(
          saved && saved.approved_wording === wording
            ? {
                id: fact.fact_id,
                revision: result.profile_revision,
                stage: wording ? "approved" : "stopped",
              }
            : undefined,
        );
        return result;
      });
    });
  }

  if (fallback) return fallback;
  return (
    <div className="reason-review">
      <div className="kicker">About me · Sharing choices</div>
      <h1 tabIndex={-1} ref={title}>
        {heading}
      </h1>
      {stale ? (
        <>
          <p>
            Your answers or permissions changed. Check the current wording
            before deciding.
          </p>
          <Next onClick={() => setStep(undefined)}>Review current choices</Next>
        </>
      ) : preview ? (
        <>
          <div className="reason-copy">
            <strong>In your portrait</strong>
            <p>“{preview.wording}”</p>
            <strong>If you both approve the same detail</strong>
            <p>“{preview.reason}”</p>
            {preview.fact.field === "running_day" && (
              <>
                <strong>If your schedules differ</strong>
                <p>“{runningDifference}”</p>
              </>
            )}
          </div>
          <p className="small">
            A reviewer and the person you’re introduced to could see this
            wording. Your original answer and reflection stay private.
          </p>
          <p className="small">
            Matching and photos stay as they are. If you’re already looking, an
            introduction may now be possible. A pending offer may close for
            review.
          </p>
          <Next onClick={() => decide(preview.fact, preview.wording)}>
            Allow this wording
          </Next>
          <button
            type="button"
            disabled={busy}
            className="text"
            onClick={() => {
              previous.current = `reason-${preview.fact.fact_id}`;
              setStep(undefined);
            }}
          >
            Cancel preview
          </button>
        </>
      ) : (
        <>
          {step?.stage === "approved" ? (
            <p>
              Only the wording you approved can appear. The other person needs
              to approve the same detail for a shared reason.
            </p>
          ) : step?.stage === "stopped" ? (
            <p>
              This wording is off your portrait. Matching stays on for this
              detail. What someone already saw can’t be recalled.
            </p>
          ) : (
            <p>
              These details already help Shero look. You can keep them private
              or review one sentence at a time.
            </p>
          )}
          {choices.map(({ fact, wording }) => (
            <div className="reason-copy" key={fact.fact_id}>
              <strong>
                {fact.label} ·{" "}
                {fact.share_allowed ? "Sharing allowed" : "Matching only"}
              </strong>
              <p>“{wording}”</p>
              {fact.share_allowed ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide(fact, null)}
                >
                  Stop sharing {label(fact)}
                </button>
              ) : (
                <button
                  id={`reason-${fact.fact_id}`}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setStep({ id: fact.fact_id, stage: "preview", revision })
                  }
                >
                  Preview {fact.label.toLowerCase()}
                </button>
              )}
            </div>
          ))}
          {!choices.length && (
            <p>
              No approved matching details are available for a shared reason.
            </p>
          )}
          <p className="small">
            Sharing won’t start a search or guarantee an introduction.
          </p>
          <a href="/home" className="primary">
            Check readiness
          </a>
          <a href="/review" className="text">
            Review all details
          </a>
        </>
      )}
    </div>
  );
}
