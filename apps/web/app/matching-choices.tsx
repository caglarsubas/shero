"use client";

import { useState } from "react";
import { CheckCircledIcon, LockClosedIcon } from "@radix-ui/react-icons";
import type { Fact, Profile } from "../../../packages/contracts/interview";
import { expectedUses, JointWording } from "./exact-wording";
import { Next, useApp } from "./shared";
import "./matching-choices.css";

function focusStep(heading: HTMLHeadingElement | null) {
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: "start", behavior: "instant" });
}

export function MatchingChoices({
  facts,
  revision,
  saved,
  cancel,
}: {
  facts: Fact[];
  revision: number;
  saved: (profile: Profile) => void;
  cancel: () => void;
}) {
  const { run, write, busy } = useApp();
  const [checking, setChecking] = useState(false);
  // Only differences can be submitted. The parent drops this draft when
  // another action changes the underlying profile.
  const [changed, setChanged] = useState<string[]>([]);
  const changes = facts.filter((f) => changed.includes(f.fact_id));
  const enabled = (fact: Fact) =>
    fact.use_for_matching !== changed.includes(fact.fact_id);

  function save() {
    run(async () => {
      const next = await write<Profile>("me/profile/matching", {
        expected_profile_revision: revision,
        changes: changes.map((f) => ({
          fact_id: f.fact_id,
          allowed: enabled(f),
          expected_uses: expectedUses(f),
        })),
      });
      saved(next);
    }, "Matching choices saved. Sharing stayed the same.");
  }

  return (
    <section
      id="essentials"
      className="essentials matching-choices"
      aria-labelledby="matching-title"
    >
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Your essentials
      </div>
      <h2
        key={checking ? "preview" : "choose"}
        id="matching-title"
        ref={focusStep}
        tabIndex={-1}
      >
        {checking ? "Check matching changes" : "What can Shero use?"}
      </h2>
      <p className="small">
        {checking
          ? "Only these matching choices will change."
          : "Choose each answer Shero may use to find introductions. Leave any off to stay out of search."}
      </p>
      {checking
        ? changes.map((f) => (
            <div className="choice-change" key={f.fact_id}>
              <strong>
                {f.label} · {f.value}
              </strong>
              <span>
                {enabled(f) ? (
                  <>
                    <CheckCircledIcon aria-hidden />{" "}
                    {f.confirmed
                      ? "Allow for matching"
                      : "Confirm and allow for matching"}
                  </>
                ) : (
                  "Stop using for matching"
                )}
              </span>
              {enabled(f) && f.strength === "requirement" && (
                <small>Firm requirement</small>
              )}
              {f.share_allowed && (
                <>
                  <small>
                    Still approved to share · “{f.approved_wording}”
                  </small>
                  {enabled(f) && f.approved_wording && (
                    <JointWording fact={f} wording={f.approved_wording} />
                  )}
                </>
              )}
            </div>
          ))
        : facts.map((f) => (
            <label key={f.fact_id}>
              <input
                type="checkbox"
                checked={enabled(f)}
                disabled={busy}
                onChange={() =>
                  setChanged((current) =>
                    current.includes(f.fact_id)
                      ? current.filter((id) => id !== f.fact_id)
                      : [...current, f.fact_id],
                  )
                }
              />
              <span>
                <small>{f.label}</small>
                {f.value}
                {!f.confirmed && <small>Your words · “{f.quote}”</small>}
                {f.strength === "requirement" && (
                  <small>Firm requirement</small>
                )}
              </span>
            </label>
          ))}
      <p className="small">
        {checking
          ? "Your introduction wording and photos stay the same. This won’t start a search."
          : "New suggestions are confirmed only when you save. Sharing is separate."}
        {checking &&
          changes.some((f) => f.use_for_matching) &&
          " Turning matching off stops search and can close a pending introduction."}
      </p>
      {checking ? (
        <Next onClick={save}>Save matching choices</Next>
      ) : (
        <Next disabled={!changes.length} onClick={() => setChecking(true)}>
          Preview matching changes
        </Next>
      )}
      <div className="row correction-actions">
        {checking && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setChecking(false)}
          >
            Revise choices
          </button>
        )}
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
