"use client";

import { useState } from "react";
import { ClockIcon, ReloadIcon } from "@radix-ui/react-icons";
import type {
  ReviewOption,
  ReviewQueue,
  WaitReview,
} from "../../../packages/contracts/proposals";
import { LocalTime, Presentation, useCurrent } from "./introductions";
import { focusHeading, Modal, Next, request, useApp } from "./shared";

const reasons = {
  clarify: "Needs clarification",
  fit: "Insufficient fit",
  safety: "Safety concern",
};

function waitTime(hours: number | null) {
  if (hours === null) return "Unavailable";
  if (hours === 0) return "Under an hour";
  return hours < 48 ? `${hours}h` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function Coverage({ pool }: { pool: NonNullable<ReviewQueue["pool"]> }) {
  const { eligible, explainable, vetted, supply } = pool;
  const { full, admitted, batch, targets } = supply;
  const { ready } = eligible;
  const confirmed = Math.min(vetted.max_pairs, batch.remaining);
  const stages = [
    ["Eligible", eligible.max_pairs],
    ["Explainable", explainable.max_pairs],
    ["This batch", batch.pairs],
  ] as const;
  return (
    <section className="pool-metrics" aria-label="DC pool">
      <div className="row">
        <h2>DC pool</h2>
        <span className="pool-ready">{ready} ready</span>
      </div>
      <p className="small">People who could be paired at the same time</p>
      <dl>
        {stages.map(([label, pairs]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {ready > 0 && (
                <span className="pool-bar" aria-hidden="true">
                  <span style={{ width: `${(200 * pairs) / ready}%` }} />
                </span>
              )}
              {ready ? `${2 * pairs}/${ready}` : "Unavailable"}
            </dd>
          </div>
        ))}
      </dl>
      {ready > 0 && (
        <div className="pool-waits">
          <strong>
            {full.zero} of {ready} with no options
          </strong>
          <span>Longest wait · {waitTime(full.longest_hours)}</span>
        </div>
      )}
      <p className="small">
        {!ready ? (
          "No ready members."
        ) : !pool.staffed ? (
          "Releases paused until staffing resumes."
        ) : !batch.remaining ? (
          "No places left in this batch."
        ) : !batch.pairs ? (
          "No pair is available for review."
        ) : (
          <>
            Staffing allows up to {batch.remaining} more{" "}
            {batch.remaining === 1 ? "pair" : "pairs"}. {batch.unpaired}{" "}
            {batch.unpaired === 1 ? "person" : "people"} would still be waiting.
          </>
        )}
      </p>
      <details>
        <summary>How coverage is counted</summary>
        <p>
          Each person counts once, including people with no options. Eligible
          pairs meet each other’s requirements. Explainable pairs also have
          reasons both people allow us to share.
        </p>
        <p>
          {eligible.edges} eligible pairs. {explainable.edges} explainable
          pairs. This batch shows the most we could introduce after holds and
          staffing limits. Both people must confirm before a reviewer can
          release an introduction.
        </p>
        <p>
          {confirmed} confirmed {confirmed === 1 ? "pair fits" : "pairs fit"}{" "}
          this batch. {pool.released} of {pool.capacity} introductions released.
        </p>
        {targets && (
          <>
            <h3>Weekly recruitment targets</h3>
            <ul>
              <li>
                Median options · {eligible.median} of 3 sought ·{" "}
                {targets.median ? "Met" : "Below target"}
              </li>
              <li>
                No options · {Math.round((100 * full.zero) / ready)}% ·{" "}
                {targets.zero_share ? "Within" : "Above"} 20% limit
              </li>
              <li>
                Simultaneous coverage ·{" "}
                {Math.round((200 * eligible.max_pairs) / ready)}% ·{" "}
                {targets.coverage ? "Meets" : "Below"} 80% goal
              </li>
            </ul>
            <p>
              Use these targets to guide recruitment. Keep suitable pairs moving
              without relaxing anyone’s requirements.
            </p>
            <h3>Who is waiting?</h3>
            <p>
              Median wait · {waitTime(full.median_hours)}. Waiting at least 14
              days · {full.overdue} of {full.count}. Without an explainable
              option · {supply.explainable.zero} of {ready}.
            </p>
            {admitted.count > 0 && (
              <p>
                If we reviewed only the {admitted.count} longest waits first,{" "}
                {2 * admitted.pairs} people could be paired and {admitted.zero}{" "}
                would have no options in that group. Median wait ·{" "}
                {waitTime(admitted.median_hours)}. Longest ·{" "}
                {waitTime(admitted.longest_hours)}. This comparison reserves no
                places.
              </p>
            )}
          </>
        )}
      </details>
    </section>
  );
}

function Pair({
  item,
  available,
  submit,
}: {
  item: ReviewOption;
  available: boolean;
  submit: (path: string, body: unknown, message: string) => void;
}) {
  const { members, expected_revisions, ready_hours, cards, review } = item;
  const { busy } = useApp();
  const [modal, setModal] = useState<"approve" | "hold" | "resolve">();
  const active = review && review.state !== "held";
  const name = members.join(" + ");
  return (
    <details className="review-pair" aria-label={`Pair ${name}`}>
      <summary>
        <span>
          <strong>{name}</strong>
          <span className="small">
            {review?.state === "ready"
              ? "Ready for review"
              : review?.state === "held"
                ? "On hold"
                : review
                  ? cards.length
                    ? `${review.confirmed} of 2 confirmed`
                    : "Awaiting sharing approval"
                  : item.suggested
                    ? "Suggested"
                    : "Alternative"}
          </span>
        </span>
      </summary>
      <p className="small">
        <ClockIcon aria-hidden /> Since confirmation ·{" "}
        {members.map((member, i) => `${member} ${ready_hours[i]}h`).join(" / ")}
      </p>
      <p>
        Both members currently meet the requirements. Check each presentation
        before releasing.
      </p>
      {!cards.length && (
        <p className="notice">
          Both previews are hidden until sharing is confirmed. Intent alone
          cannot release this introduction.
        </p>
      )}
      {cards.map((card, index) => (
        <div key={card.actor} className="review-preview">
          <p className="kicker">What member {members[index]} sees</p>
          <Presentation card={card} />
        </div>
      ))}
      <p className="small">
        Profile revisions ·{" "}
        {members.map((m, i) => `${m} v${expected_revisions[i]}`).join(", ")}.
        Eligibility and permissions are checked again at release.
      </p>
      {active ? (
        <>
          <p>
            {review.confirmed} of 2 intent checks confirmed. Valid until{" "}
            <LocalTime instant={review.expires_at} />.
          </p>
          <Next
            disabled={!available || !cards.length || review.state !== "ready"}
            onClick={() => setModal("approve")}
          >
            Approve introduction
          </Next>
          <button
            type="button"
            className="text"
            disabled={busy}
            onClick={() => setModal("hold")}
          >
            Hold pair
          </button>
          {modal && (
            <Modal
              title={modal === "hold" ? `Hold ${name}?` : `Release ${name}?`}
              close={() => setModal(undefined)}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = new FormData(e.currentTarget).get("reason");
                  setModal(undefined);
                  submit(
                    `reviews/${review.id}/${modal}`,
                    {
                      expected_revisions,
                      review_version: review.review_version,
                      ...(modal === "hold" && { reason }),
                    },
                    modal === "hold" ? "Pair on hold" : "Introduction released",
                  );
                }}
              >
                {modal === "hold" ? (
                  <label>
                    Private hold reason
                    <select name="reason" required>
                      <option value="">Choose a reason</option>
                      {Object.entries(reasons).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <>
                    <p>
                      This reserves both members, opens their introductions and
                      starts the 48-hour window. A release uses one place in
                      this batch even if later withdrawn.
                    </p>
                    <label>
                      <input type="checkbox" required />I checked both cards,
                      reasons and permissions.
                    </label>
                  </>
                )}
                <Next
                  type="submit"
                  disabled={
                    modal === "approve" &&
                    (!available || !cards.length || review.state !== "ready")
                  }
                >
                  {modal === "hold" ? "Confirm hold" : "Release introduction"}
                </Next>
                <button
                  type="button"
                  className="text"
                  onClick={() => setModal(undefined)}
                >
                  Cancel
                </button>
              </form>
            </Modal>
          )}
        </>
      ) : review ? (
        <>
          <p className="small">
            {review.expired
              ? "The intent window has closed. The hold still needs review."
              : "Check the reason for the hold before asking for new confirmations."}
          </p>
          <Next disabled={!available} onClick={() => setModal("resolve")}>
            Resolve hold
          </Next>
          {modal === "resolve" && (
            <Modal
              title={`Resolve hold for ${name}?`}
              close={() => setModal(undefined)}
            >
              {review.hold_reason && (
                <p>Private reason · {reasons[review.hold_reason]}</p>
              )}
              <p>
                Shero will check both members’ eligibility again. This step
                won’t release an introduction.
              </p>
              <p>
                {review.expired ? (
                  <>
                    The original deadline passed on{" "}
                    <LocalTime instant={review.expires_at} />. Resolving clears
                    this hold. Request new intent checks separately.
                  </>
                ) : (
                  <>
                    Both members must confirm again by the original deadline of{" "}
                    <LocalTime instant={review.expires_at} />.
                  </>
                )}
              </p>
              <Next
                disabled={!available}
                onClick={() => {
                  setModal(undefined);
                  submit(
                    `reviews/${review.id}/resolve`,
                    {
                      expected_revisions,
                      review_version: review.review_version,
                      ...(review.expired && { expired: true }),
                    },
                    review.expired
                      ? "Expired hold cleared"
                      : "Hold resolved and fresh checks requested",
                  );
                }}
              >
                {review.expired
                  ? "Clear expired hold"
                  : "Request fresh intent checks"}
              </Next>
              <button
                type="button"
                className="text"
                onClick={() => setModal(undefined)}
              >
                Cancel
              </button>
            </Modal>
          )}
        </>
      ) : (
        <>
          <p className="small">
            Ask each member privately about the next two weeks. Neither person’s
            identity is shared at this step.
          </p>
          <Next
            disabled={!available}
            onClick={() =>
              submit(
                "reviews",
                { members, expected_revisions },
                "Intent checks requested",
              )
            }
          >
            Request intent checks
          </Next>
        </>
      )}
    </details>
  );
}

const dcDay = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
});

function WaitCheck({
  actor,
  days,
  submit,
}: {
  actor: string;
  days: number;
  submit: (path: string, body: unknown, message: string) => void;
}) {
  const { run, busy } = useApp();
  const [review, setReview] = useState<WaitReview>();
  const close = () => setReview(undefined);
  return (
    <div className="note">
      <p>
        Member {actor} · {days} days
      </p>
      <button
        type="button"
        className="text"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const reply = await request<ReviewQueue>(
              `reviews/waits/${actor.toLowerCase()}`,
            );
            setReview(reply.wait_review);
          })
        }
      >
        Check member {actor}
      </button>
      {review && (
        <Modal title={`Member ${actor} · ${days} days`} close={close}>
          <p>
            Ready until <LocalTime instant={review.expires_at} />.
          </p>
          {review.previous_review_at && (
            <p className="small">
              Last reviewed <LocalTime instant={review.previous_review_at} />.
            </p>
          )}
          <p className="small">
            Check the available pairs and any holds first. This records your
            review on the member’s Home screen. It leaves preferences unchanged
            and sends no offer.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const next = new FormData(e.currentTarget).get("next");
              close();
              submit(
                "reviews/waits",
                {
                  actor,
                  revision: review.revision,
                  reviewed: true,
                  next_day: next === "unknown" ? null : next,
                },
                "Wait review recorded",
              );
            }}
          >
            <label>
              Next DC review
              <select name="next" required defaultValue="">
                <option value="" disabled>
                  Choose an outcome
                </option>
                <option value="unknown">No date scheduled</option>
                {review.days_available.map((day) => (
                  <option key={day} value={day}>
                    {dcDay.format(new Date(`${day}T16:00:00Z`))}
                  </option>
                ))}
              </select>
            </label>
            <p className="small">
              Only commit to a day you can cover before readiness expires. Leave
              the date open if you’re unsure.
            </p>
            <label>
              <input type="checkbox" required />I checked this wait and can
              cover any date I chose.
            </label>
            <Next type="submit">Record review</Next>
            <button type="button" className="text" onClick={close}>
              Cancel
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function Queue({ initial }: { initial: ReviewQueue }) {
  const { value, change, refresh, fallback } = useCurrent(initial, "reviews");
  const { waits, pool } = value;
  const { run, write, busy } = useApp();
  function submit(path: string, body: unknown, message: string) {
    run(async () => {
      await change(() => write<ReviewQueue>(path, body));
      focusHeading();
    }, message);
  }
  return (
    <>
      <div className="row">
        <div className="kicker">Local reviewer</div>
        <button
          type="button"
          className="text"
          disabled={busy}
          onClick={refresh}
        >
          <ReloadIcon aria-hidden /> Refresh
        </button>
      </div>
      <h1 tabIndex={-1}>Review queue</h1>
      {fallback ?? (
        <>
          {pool ? (
            <>
              <p className="small">
                Last checked <LocalTime instant={pool.as_of} />
              </p>
              <Coverage pool={pool} />
              <h2>Pairs to consider</h2>
              <p className="small">
                Suggestions keep members in one pair at a time. Only a reviewer
                can release a pair. A hold keeps it out of this release.
              </p>
              {!pool.staffed && (
                <p className="note">No staffed batch. Release is paused.</p>
              )}
              {pool.capacity <= pool.released && (
                <p className="note">
                  Batch full. No further introductions can be released.
                </p>
              )}
              {pool.options.length === 0 && (
                <p>No pairs to review right now.</p>
              )}
              {pool.options.map((item) => (
                <Pair
                  key={`${item.members.join("-")}-${item.expected_revisions.join("-")}-${item.review?.id}-${item.review?.review_version}-${!!item.review?.expired}`}
                  item={item}
                  available={pool.staffed && pool.released < pool.capacity}
                  submit={submit}
                />
              ))}
            </>
          ) : (
            <p>Coverage unavailable. No proposals to review right now.</p>
          )}
          <section>
            <h2>Extended waits</h2>
            <p className="small">Follow up on waits of 14 days or longer.</p>
            {waits.length === 0 ? (
              <p>No extended waits due for review.</p>
            ) : (
              waits.map((row) => (
                <WaitCheck key={row.actor} {...row} submit={submit} />
              ))
            )}
          </section>
        </>
      )}
    </>
  );
}
