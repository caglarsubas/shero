"use client";

import {
  ArrowRightIcon,
  EyeOpenIcon,
  LockClosedIcon,
  MixerHorizontalIcon,
} from "@radix-ui/react-icons";
import type { Audience } from "../../../packages/db/portrait";
import { useCurrent } from "./introductions";
import { request, useApp } from "./shared";
import { PortraitButton } from "./review-summary";
import { Portrait } from "./setup";
import "./audience.css";

export const audiencePath = "me/profile/audience";

export function AudiencePage({ initial }: { initial: Audience }) {
  const { value, change, fallback } = useCurrent(initial, audiencePath);
  const { run, write, busy } = useApp();
  const { wording, matching, private_details, photos, community } = value;

  function withdraw(
    fact_id: string,
    purpose: "sharing" | "matching",
    label: string,
  ) {
    run(
      async () => {
        await change(async () => {
          await write("me/permissions/revoke", {
            fact_id,
            purpose,
            expected_profile_revision: value.profile_revision,
          });
          return request<Audience>(audiencePath);
        });
        requestAnimationFrame(() => document.getElementById(purpose)?.focus());
      },
      purpose === "sharing"
        ? `Sharing stopped for ${label}. Your matching choice stayed the same.`
        : `Matching stopped for ${label}. Your sharing choice stayed the same.`,
    );
  }
  if (fallback) return fallback;
  return (
    <div className="audience">
      <div className="kicker">About me · Saved choices</div>
      <h1>Who can see what?</h1>
      <p className="small">
        You decide what helps Shero look and what someone else can see. Each
        choice works separately.
      </p>
      <section className="audience-share" aria-labelledby="sharing">
        <h2 id="sharing" tabIndex={-1}>
          <EyeOpenIcon aria-hidden />
          In an introduction
        </h2>
        {wording.map(({ id, label, text }) => (
          <div key={id} className="audience-line">
            <blockquote>“{text}”</blockquote>
            <div className="row">
              <a className="text" href={`/review#fact-${id}`}>
                Review {label.toLowerCase()}
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => withdraw(id, "sharing", label)}
              >
                Stop sharing
              </button>
            </div>
          </div>
        ))}
        {!wording.length && <p>No wording approved.</p>}
        {photos.length ? (
          <div className="portrait-samples">
            {photos.map((fixture) => (
              <div
                role="img"
                key={fixture}
                aria-label={`Approved ${fixture} photo`}
              >
                <Portrait fixture={fixture} />
              </div>
            ))}
          </div>
        ) : (
          <p className="small">No photos approved.</p>
        )}
        <div className="actions">
          <PortraitButton />
        </div>
      </section>
      <section aria-labelledby="matching">
        <h2 id="matching" tabIndex={-1}>
          <MixerHorizontalIcon aria-hidden />
          For matching
        </h2>
        {matching.length ? (
          matching.map(({ id, label, value, strength }) => (
            <div key={id} className="audience-line">
              <strong>
                {label} · {value}
              </strong>
              <div className="row">
                <a className="text" href={`/review#fact-${id}`}>
                  {strength === "requirement"
                    ? "Review requirement"
                    : "Review preference"}
                </a>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => withdraw(id, "matching", label)}
                >
                  Stop matching
                </button>
              </div>
            </div>
          ))
        ) : (
          <p>No interview answers approved for matching.</p>
        )}
        <p className="small">
          Changing a required detail can pause search or close a pending offer.
          Previous views can’t be recalled.
        </p>
      </section>
      <section aria-labelledby="private-details">
        <h2 id="private-details">
          <LockClosedIcon aria-hidden />
          Only you
        </h2>
        <p className="small">
          Your original answers and private reflection stay out of
          introductions. These details also stay out of matching.
        </p>
        {private_details.length ? (
          private_details.map(({ id, label }) => (
            <a key={id} className="audience-source" href={`/review#fact-${id}`}>
              {label}
              <ArrowRightIcon aria-hidden />
            </a>
          ))
        ) : (
          <p>No other interview details.</p>
        )}
      </section>
      <section aria-label="Other choices">
        <h2>Other choices</h2>
        {community && (
          <p className="small">
            {community.matching
              ? "A shared community may help with matching."
              : "Community matching is off."}{" "}
            {community.wording
              ? `“${community.wording}” needs both people’s permission and a review before it can appear.`
              : "Community sharing is off."}
          </p>
        )}
        <div className="actions">
          <a className="text" href="/preferences">
            Meeting preferences
          </a>
          <a className="text" href="/setup/photos">
            Photos and verification
          </a>
          <a className="text" href="/communities">
            Communities
          </a>
        </div>
      </section>
      <a href="/review" className="primary">
        Back to review
        <ArrowRightIcon aria-hidden />
      </a>
    </div>
  );
}
