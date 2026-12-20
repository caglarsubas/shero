import { useRef, useState } from "react";
import { windows } from "../../../packages/contracts/candidates";
import {
  ArrowRightIcon,
  CheckCircledIcon,
  CircleIcon,
} from "@radix-ui/react-icons";
import { type Home, Next, useApp } from "./shared";
import "./search-setup.css";

type Gate = NonNullable<Home["gate"]>;
const statuses = {
  approved: "Matching on",
  confirm: "Check answer",
  clarify: "Clarify",
  restricted: "Private only",
  private: "Matching off",
  needed: "No answer",
};

function photoHint({ checks, verification }: Gate) {
  if (checks.complete)
    return "Simulated checks passed. Your lead photo is shared.";
  if (verification === "appeal_pending")
    return "Your photo appeal is waiting for a simulated reviewer. No decision date yet. You can wait or retry now.";
  if (verification === "failed_capture")
    return "Photo capture failed. Check your review options or try again.";
  if (verification === "approved")
    return "Your lead photo is private. You can leave it that way and stay out of search.";
  if (checks.has_photo)
    return "Run the three simulated checks and review photo sharing.";
  return "Choose a lead photo, check who can see it and try the simulated checks.";
}

export function SearchSetup({ gate }: { gate: Gate }) {
  const { essentials, conflicts, held_requirement, missing } = gate;
  const detailsReady = !missing.length && !held_requirement;
  const settingsReady = gate.has_settings && !conflicts.length;
  const rows = [
    {
      title: "Review my details",
      href: missing.length ? "/review#essentials" : "/review",
      ready: detailsReady,
      summary: (
        <>
          <span className="setup-detail">
            <span>Relationship goal</span>
            <span>{statuses[essentials.relationship_intent]}</span>
          </span>
          <span className="setup-detail">
            <span>Time to meet</span>
            <span>{statuses[essentials.availability]}</span>
          </span>
          <span className="setup-detail">
            <span>Travel limit</span>
            <span>{statuses[essentials.travel_limit]}</span>
          </span>
          {held_requirement && (
            <span>A firm requirement needs your review.</span>
          )}
          {essentials.relationship_intent === "restricted" && (
            <span>
              This pilot is for people seeking a committed relationship. You can
              keep your choices as they are.
            </span>
          )}
        </>
      ),
    },
    {
      title: "Photos and verification",
      href:
        gate.verification === "failed_capture" ||
        gate.verification === "appeal_pending"
          ? "/setup/photos#check-results"
          : "/setup/photos",
      ready: gate.checks.complete,
      summary: photoHint(gate),
    },
    {
      title: "Meeting preferences",
      href: "/preferences",
      ready: settingsReady,
      summary: !gate.has_settings ? (
        "Choose who you’d like to meet, where and when."
      ) : conflicts.length ? (
        <>
          {conflicts.includes("time") && (
            <span>None of your chosen times fit your availability.</span>
          )}
          {conflicts.includes("area") && (
            <span>
              None of your chosen areas fit your travel limit using demo travel
              times.
            </span>
          )}
          <span>Review either choice or leave search off.</span>
        </>
      ) : (
        "Saved for matching."
      ),
    },
  ];
  const next = rows.find((row) => !row.ready);
  return (
    <section className="search-setup" aria-label="Search setup">
      <p>
        Your review is saved. You’re out of search until you complete setup and
        verification, then confirm you’re ready.
      </p>
      <ul>
        {rows.map((row, i) => (
          <li key={row.title}>
            <a
              href={row.href}
              aria-labelledby={`setup-title-${i}`}
              aria-describedby={`setup-info-${i}`}
              className={row === next ? "setup-next" : undefined}
            >
              {row.ready ? (
                <CheckCircledIcon aria-hidden />
              ) : (
                <CircleIcon aria-hidden />
              )}
              <span>
                <strong id={`setup-title-${i}`}>{row.title}</strong>
                <span id={`setup-info-${i}`} className="setup-info">
                  {row === next && (
                    <span className="setup-next-label">Next step</span>
                  )}
                  {row.summary}
                </span>
              </span>
              <ArrowRightIcon aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      <p className="small">
        You can keep details private and stay out of search. Your reflection is
        optional. No review date is scheduled.
      </p>
    </section>
  );
}

export function ReasonNotice() {
  return (
    <div>
      <p className="small">
        <strong>Introductions are on hold.</strong> You can search privately. An
        introduction needs a reason both people allow Shero to use for matching
        and share with each other.
      </p>
      <a className="text" href="/review#sharing">
        Review sharing choices <ArrowRightIcon aria-hidden />
      </a>
    </div>
  );
}

// A foreground poll can replace the snapshot beneath a member's finger.
// Keep the original revision pinned until they explicitly review the change.
export function ReadinessReview({
  gate,
  confirm,
}: {
  gate: Gate;
  confirm: (revision: string, reviewed?: true) => void;
}) {
  const { run } = useApp();
  const review = gate.confirmation;
  const [seen, setSeen] = useState(review?.revision);
  const [reviewed, setReviewed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  if (!review) return null;
  if (review.revision !== seen)
    return (
      <div className="note">
        <p role="status">
          Your search details changed. Check them again before you confirm.
        </p>
        <Next
          onClick={() =>
            run(async () => {
              setReviewed(false);
              setSeen(review.revision);
              requestAnimationFrame(() => heading.current?.focus());
            })
          }
        >
          Review updated details
        </Next>
      </div>
    );
  const { fit } = review;
  return (
    <section className="ready-review" aria-labelledby="ready-title">
      <h2 id="ready-title" tabIndex={-1} ref={heading}>
        Before you start looking
      </h2>
      <p className="small">
        Check the details Shero can use for matching. Your reflection stays
        private.
      </p>
      <dl>
        <div>
          <dt>Goal</dt>
          <dd>{gate.intent}</dd>
        </div>
        <div>
          <dt>When</dt>
          <dd>
            {gate.availability}
            {fit?.windows && (
              <span>
                {fit.windows.map((w) => windows[w]).join(" · ")} (DC time)
                {review.windows_through && ` through ${review.windows_through}`}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Travel</dt>
          <dd>
            Up to {review.travel_limit}
            {fit?.zones && (
              <span>
                {fit.zones
                  .map((z) => `${z[0].toUpperCase()}${z.slice(1)} DC`)
                  .join(" · ")}
              </span>
            )}
          </dd>
        </div>
      </dl>
      {fit && !review.has_reason_wording ? (
        <ReasonNotice />
      ) : fit ? (
        <p className="small">
          Only times and areas that fit your limits are shown. Confirming won’t
          change what others can see.
        </p>
      ) : (
        <p className="small">
          This waiting example has no meeting preferences. It can’t receive an
          introduction.
        </p>
      )}
      <a className="text" href="/permissions">
        Review approved uses <ArrowRightIcon aria-hidden />
      </a>
      {review.needs_requirement_review && (
        <div className="note">
          <p>
            A requirement expired. We removed the answer and stopped your
            search. To keep that limit, add it again with “Change a detail” and
            mark it as a requirement before you restart.
          </p>
          <a className="text" href="/review">
            Review or add a requirement <ArrowRightIcon aria-hidden />
          </a>
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            I’m ready to search using only my current requirements.
          </label>
        </div>
      )}
      <Next
        disabled={review.needs_requirement_review && !reviewed}
        onClick={() => confirm(review.revision, reviewed ? true : undefined)}
      >
        My intent is current and I can meet within 14 days
      </Next>
    </section>
  );
}
