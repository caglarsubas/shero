"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircledIcon, LockClosedIcon } from "@radix-ui/react-icons";
import {
  grounds,
  objections,
  outcomes,
  sanctions,
  type Action,
  type Finding,
  type SafetyRecord,
} from "../../../packages/contracts/fraud";
import type { CaseDetail } from "../../../packages/contracts/evidence";
import type { Task } from "../../../packages/contracts/operations";
import { LocalTime, useCurrent } from "./introductions";
import { Next, request, useApp } from "./shared";
import "./fraud.css";

const effects: Record<Action, string> = {
  warn: "You can still use Shero. Keep money and sign-in codes out of conversations.",
  restrict:
    "Introductions, plans and messages stop. You can still review your profile and manage privacy.",
  suspend:
    "Sessions end. Sign back in for Safety, an appeal or your account controls.",
  close:
    "Sessions end. Only safety and account controls remain available. There is no automatic end date.",
};
const title: Record<Action, string> = {
  warn: "Written warning",
  restrict: "Contact paused",
  suspend: "Account suspended",
  close: "Account closed",
};

export function MemberDecisions() {
  const { busy, run, write } = useApp();
  const { value, change, fallback, refresh } = useCurrent<
    SafetyRecord | undefined
  >(undefined, "me/safety");
  const [appealing, setAppealing] = useState("");
  const [reason, setReason] = useState("");
  const receipt = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!busy) void refresh();
  }, [busy, refresh]);
  if (fallback) return fallback;
  if (!value) return <p role="status">Checking safety decisions…</p>;
  return (
    <>
      {value.actions.map((a) => {
        const reversed = a.state === "reinstated";
        const stopped = a.action !== "warn";
        return (
          <section
            className="action-record"
            key={a.id}
            aria-label="Your safety decision"
          >
            <div className="kicker">
              <LockClosedIcon aria-hidden /> Only you · Safety decision
            </div>
            <h2 tabIndex={-1} ref={appealing === a.id ? receipt : undefined}>
              {reversed
                ? stopped
                  ? "Restriction lifted"
                  : "Warning withdrawn"
                : a.state === "expired"
                  ? "Restriction ended"
                  : title[a.action]}
            </h2>
            {reversed ? (
              <p>
                A second reviewer reversed this decision. Other account
                requirements still apply.
              </p>
            ) : (
              <p>
                <strong>{grounds[a.reason]}</strong>
              </p>
            )}
            <p className="small">
              {a.state !== "active" && "Original decision · "}
              {sanctions[a.action]} · <LocalTime instant={a.starts_at} />
            </p>
            {a.ends_at && !reversed && (
              <strong>
                {a.state === "expired" ? "Ended" : "Ends"}{" "}
                <LocalTime instant={a.ends_at} />
              </strong>
            )}
            {a.state === "active" && <p>{effects[a.action]}</p>}
            {stopped && (
              <p className="small">
                Blocks stay in place. Closed chats stay closed and canceled
                messages won’t be sent. Confirm readiness again before returning
                to search.
              </p>
            )}
            {a.outcome ? (
              <p className="appeal-result">
                <CheckCircledIcon aria-hidden /> Appeal reviewed ·{" "}
                {outcomes[a.outcome]}
              </p>
            ) : a.appealed ? (
              <div className="appeal-result" role="status">
                <strong>Appeal received</strong>
                {a.due_at && (
                  <p>
                    Review due by <LocalTime instant={a.due_at} /> in this
                    rehearsal.
                  </p>
                )}
              </div>
            ) : appealing === a.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reason) return;
                  run(async () => {
                    await change(() =>
                      write<SafetyRecord>("me/safety", { id: a.id, reason }),
                    );
                    requestAnimationFrame(() => receipt.current?.focus());
                  }, "Appeal received.");
                }}
              >
                <label>
                  Why ask for a review?
                  <select
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  >
                    <option value="">Choose a reason</option>
                    {choices(objections)}
                  </select>
                </label>
                <p className="small">
                  A different responder reviews this once. The decision stands
                  during review.
                </p>
                <div className="action-pair">
                  <button
                    type="button"
                    onClick={() => setAppealing("")}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <Next type="submit" disabled={!reason}>
                    Submit appeal
                  </Next>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setReason("");
                  setAppealing(a.id);
                }}
              >
                Appeal decision
              </button>
            )}
          </section>
        );
      })}
      {value.receipts.map((r) => (
        <p className="response-clock" key={r.id}>
          Receipt {r.id.slice(0, 8)} ·{" "}
          {r.urgent ? "Urgent response" : "Response"} due by{" "}
          <LocalTime instant={r.due_at} /> in this rehearsal.
        </p>
      ))}
    </>
  );
}
function choices(items: Record<string, string>) {
  return Object.entries(items).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ));
}

export function DecisionDesk({
  detail,
  task,
  refresh,
}: {
  detail: CaseDetail;
  task: Task;
  refresh: () => void;
}) {
  const { busy, run, write } = useApp();
  const [info, setInfo] = useState<Finding>();
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState("");
  const [reason, setReason] = useState("");
  const [action, setAction] = useState<Action | "">("");
  const [review, setReview] = useState(false);
  const summary = useRef<HTMLHeadingElement>(null);
  const selector = useRef<HTMLSelectElement>(null);
  const path = `safety/findings/${detail.id}`;
  const eligible = detail.messages.filter((m) => !m.reporter);
  const identity = detail.category === "impersonation";
  const appeal = !!task.challenge_open;
  const groundsList: Record<string, string> = identity
    ? { impersonation: grounds.impersonation }
    : { money: grounds.money, credentials: grounds.credentials };
  useEffect(() => {
    if (review) summary.current?.focus();
    else if (info) selector.current?.focus();
  }, [review, info]);
  if (!identity && detail.category !== "scam") return null;
  if (!appeal && task.state !== "acknowledged") return null;
  if (task.handoff_pending) return <p>Complete the handoff before deciding.</p>;
  if (!eligible.length)
    return (
      <p>
        No message from the other member was submitted. A report alone cannot
        justify action.
      </p>
    );
  const load = () =>
    run(async () => {
      setFailed(false);
      try {
        // Reopen under the current assignment after triage or a handoff.
        await request(`safety/cases/${detail.id}`);
        const next =
          identity && !appeal
            ? await write<Finding>(path, {
                action: "recheck",
                expected_revision: task.revision,
                confirmed: true,
              })
            : await request<Finding>(path);
        if (next.revision !== task.revision || !!next.appeal !== appeal) {
          setFailed(true);
          refresh();
          return;
        }
        setInfo(next);
      } catch {
        setFailed(true);
        refresh();
      }
    });
  const outcome = reason === "supported" ? "uphold" : "reinstate";
  const submit = () =>
    run(async () => {
      try {
        await write<Finding>(path, {
          action: appeal ? outcome : action,
          reason,
          expected_revision: task.revision,
          confirmed: true,
          ...(!appeal && {
            position: Number(position),
            ...(info?.check && { check: info.check }),
          }),
        });
        refresh();
      } catch {
        setFailed(true);
        setInfo(undefined);
        refresh();
      }
    }, "Decision recorded.");
  return (
    <section className="action-record" aria-label="Evidence review">
      <div className="kicker">Restricted · Human decision</div>
      <h3>{appeal ? "Member appeal" : "Review a finding"}</h3>
      {failed ? (
        <p role="alert">
          Decision unavailable. Close and reopen this case to check its status.
        </p>
      ) : !info ? (
        <>
          <p>
            A report alone is never proof. Use only the submitted messages
            {identity ? " and the authorized simulated check" : ""}.{" "}
            {identity &&
              !appeal &&
              "Recheck the current approved fixture only. No images or identity details will be shown."}
          </p>
          <button type="button" onClick={load} disabled={busy}>
            {appeal
              ? "Review appeal"
              : identity
                ? "Run simulated recheck"
                : "Review evidence"}
          </button>
        </>
      ) : identity && !appeal && !info.check ? (
        <p>No current, authorized identity check. No action available.</p>
      ) : (
        <>
          {info.action && info.reason && info.appeal && (
            <>
              <p>
                {grounds[info.reason]} · Message {info.position}
              </p>
              <p>{sanctions[info.action]}</p>
              {info.ends_at && (
                <p>
                  Original end <LocalTime instant={info.ends_at} />
                </p>
              )}
              <p>
                <strong>Appeal</strong> · {objections[info.appeal]}
              </p>
            </>
          )}
          {review ? (
            <>
              <h3 tabIndex={-1} ref={summary}>
                Check your decision
              </h3>
              {appeal ? (
                <p>{outcomes[reason as keyof typeof outcomes]}</p>
              ) : (
                <>
                  <p>
                    Message {position} ·{" "}
                    {grounds[reason as keyof typeof grounds]}
                  </p>
                  <p>
                    <strong>{action && sanctions[action]}</strong>
                  </p>
                </>
              )}
              <p>
                {appeal
                  ? outcome === "uphold"
                    ? "The original decision and its end date stand."
                    : "Lift this decision only. Keep all blocks and canceled contact."
                  : action === "warn"
                    ? "This records a warning without changing access."
                    : "This closes active introductions and conversations, cancels pending contact and ends the current search."}
              </p>
              <p className="small">
                {!appeal &&
                  (action === "suspend" || action === "close") &&
                  "All sessions end. "}
                The member sees the reason. The reporter stays private.
              </p>
              <div className="action-pair">
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => setReview(false)}
                >
                  Edit
                </button>
                <Next onClick={submit}>
                  {appeal
                    ? outcome === "uphold"
                      ? "Uphold finding"
                      : "Reverse finding"
                    : "Apply decision"}
                </Next>
              </div>
            </>
          ) : (
            <>
              {!appeal && (
                <>
                  {identity && (
                    <p className="small">
                      Simulated verification is current. This check cannot
                      establish impersonation.
                    </p>
                  )}
                  <label>
                    Supporting evidence
                    <select
                      ref={selector}
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                    >
                      <option value="">Choose a message</option>
                      {eligible.map((m) => (
                        <option key={m.position} value={m.position}>
                          Message {m.position} · Other member
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                {appeal ? "Review outcome" : "Reviewed finding"}
                <select
                  ref={appeal ? selector : undefined}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                >
                  <option value="">Choose a reason</option>
                  {choices(appeal ? outcomes : groundsList)}
                </select>
              </label>
              {!appeal && (
                <label>
                  Proportionate action
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value as Action)}
                  >
                    <option value="">Choose an action</option>
                    {choices(sanctions)}
                  </select>
                </label>
              )}
              <Next
                disabled={!reason || (!appeal && (!position || !action))}
                onClick={() => setReview(true)}
              >
                Review decision
              </Next>
            </>
          )}
        </>
      )}
    </section>
  );
}
