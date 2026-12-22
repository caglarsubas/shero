"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Fact, Profile } from "../../../packages/contracts/interview";
import {
  reasonChoice,
  runningDifference,
} from "../../../packages/domain/reasons";
import { useCurrent } from "./introductions";
import { expectedUses } from "./exact-wording";
import { PortraitButton } from "./review-summary";
import { Issue, Next, useApp } from "./shared";
import "./reason-review.css";

type Step = {
  id: string;
  revision: number;
  stage: "preview" | "approved" | "stopped" | "uncertain";
};

const label = (f: Fact) =>
  f.field === "relationship_intent" ? "goal" : f.label.toLowerCase();

export function ReasonReview({ initial }: { initial: Profile }) {
  const { run, write, busy } = useApp();
  const { value, change, fallback } = useCurrent(initial, "me/profile");
  const [step, setStep] = useState<Step>();
  const description = useId();
  const recovery = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const previous = useRef<string>(null);
  const revision = value.profile_revision;
  const choices = value.review.facts.flatMap((fact) => {
    const choice = reasonChoice(fact);
    return choice ? [{ fact, ...choice }] : [];
  });
  const selected = step && choices.find((x) => x.fact.fact_id === step.id);
  const uncertain = step?.stage === "uncertain";
  const stale =
    !!step &&
    (uncertain ||
      step.revision !== revision ||
      !selected ||
      (step.stage === "approved") !== selected.fact.share_allowed);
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
    if (busy) return;
    if (fallback) {
      recovery.current?.querySelector("button")?.focus();
      return;
    }
    const restore =
      !step && previous.current
        ? document.getElementById(previous.current)
        : null;
    previous.current = null;
    if (restore) {
      restore.focus();
    } else {
      title.current?.focus();
      // Frame the decision, including Cancel, above the mobile browser bars.
      if (step?.stage === "preview" && !stale)
        title.current?.scrollIntoView({ block: "start" });
    }
  }, [stale, step, busy, fallback]);

  function decide(fact: Fact, wording: string | null) {
    run(async () => {
      // If a response was lost, read the current choices once. Never retry
      // a disclosure automatically or infer success from the button tap.
      const request = {
        fact_id: fact.fact_id,
        expected_profile_revision: revision,
        expected_uses: expectedUses(fact),
      };
      try {
        await change(async () => {
          const result = wording
            ? await write<Profile>("me/profile/sharing", {
                ...request,
                approved_wording: wording,
                ...(fact.sharing_expired && { sharing_end: null }),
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
      } catch (error) {
        // change() rechecks the server before returning a failed write. Keep
        // either action unavailable until the member reviews current choices.
        if (
          !(error instanceof Issue) ||
          (error.code !== "OFFLINE" && error.status < 500)
        )
          throw error;
        setStep({ id: fact.fact_id, revision, stage: "uncertain" });
      }
    });
  }

  if (fallback) return <div ref={recovery}>{fallback}</div>;
  return (
    <div className="reason-review">
      <div className="kicker">About me · Sharing choices</div>
      <h1
        key={heading}
        tabIndex={-1}
        ref={title}
        aria-describedby={description}
      >
        {heading}
      </h1>
      {stale ? (
        <>
          <p id={description}>
            {uncertain ? (
              <>
                We couldn’t confirm your last request.{" "}
                {selected
                  ? `Sharing is ${selected.fact.share_allowed ? "on" : "off"} for your ${selected.fact.label.toLowerCase()} right now.`
                  : "This detail is no longer available here."}
              </>
            ) : (
              "Your answers or permissions changed. Check the current wording before deciding."
            )}
          </p>
          <Next onClick={() => setStep(undefined)}>Review current choices</Next>
        </>
      ) : preview ? (
        <>
          <p id={description} className="reason-audience">
            A reviewer and the person you’re introduced to may see these words.
            Your original answer and reflection stay private.
          </p>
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
            {preview.fact.sharing_expired && (
              <>
                Your previous permission ended. This approval lasts until the
                source expires. To set a shorter date,{" "}
                <a href={`/review#fact-${preview.fact.fact_id}`}>
                  review this detail
                </a>
                .{" "}
              </>
            )}
            Matching and photos stay the same. If you’re looking, this may
            enable an introduction or close a pending offer for review.
          </p>
          <div className="reason-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                previous.current = `reason-${preview.fact.fact_id}`;
                setStep(undefined);
              }}
            >
              Cancel preview
            </button>
            <button
              className="solid"
              type="button"
              disabled={busy}
              onClick={() => decide(preview.fact, preview.wording)}
            >
              Allow this wording
            </button>
          </div>
        </>
      ) : (
        <>
          <p id={description}>
            {step?.stage === "approved"
              ? "Only the wording you approved can appear. The other person needs to approve the same detail for a shared reason."
              : step?.stage === "stopped"
                ? "This wording is off your portrait. Matching stays on for this detail. What someone already saw can’t be recalled."
                : "These details already help Shero look. You can keep them private or review one sentence at a time."}
          </p>
          <PortraitButton />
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
