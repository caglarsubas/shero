"use client";

import { useState } from "react";
import { ClockIcon, ReloadIcon } from "@radix-ui/react-icons";
import type {
  ReviewOption,
  ReviewQueue,
  WaitReview,
  Stats,
} from "../../../packages/contracts/proposals";
import { LocalTime, Presentation, useCurrent } from "./introductions";
import { focusHeading, Modal, Next, request, useApp } from "./shared";

function coverage(stats: Stats) {
  return stats.ready ? `${2 * stats.max_pairs}/${stats.ready}` : "Unavailable";
}

function Coverage({ pool }: { pool: NonNullable<ReviewQueue["pool"]> }) {
  const { eligible, explainable, vetted } = pool;
  return (
    <div className="pool-metrics">
      <div className="row">
        <h2>Coverage</h2>
        <span className="small">
          {pool.released} of {pool.capacity} released this batch
        </span>
      </div>
      <dl>
        {(
          [
            ["Eligible", eligible],
            ["Explainable", explainable],
            ["Confirmed", vetted],
          ] as const
        ).map(([label, stats]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{coverage(stats)}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>How coverage is counted</summary>
        <p>
          Members who could be paired at once, out of everyone ready, before the
          batch limit. Each person can appear once. People with no options stay
          in the total.
        </p>
        <p>
          {eligible.edges} eligible pairs. {explainable.edges} have reasons that
          can be shared both ways. {vetted.edges} have current intent
          confirmations from both members.
        </p>
        <p>
          {eligible.ready
            ? `Median options per person · ${eligible.median}. No options · ${eligible.degrees.filter((degree) => degree === 0).length} of ${eligible.ready}.`
            : "No ready members."}
        </p>
      </details>
    </div>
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
  const [modal, setModal] = useState<"approve" | "hold">();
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
                  ? `${review.confirmed} of 2 confirmed`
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
            disabled={!available || review.state !== "ready"}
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
                      <option value="clarify">Needs clarification</option>
                      <option value="fit">Insufficient fit</option>
                      <option value="safety">Safety concern</option>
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
                  disabled={modal === "approve" && !available}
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
            {review ? "Request fresh intent checks" : "Request intent checks"}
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
                  key={`${item.members.join("-")}-${item.expected_revisions.join("-")}-${item.review?.id}-${item.review?.review_version}`}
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
