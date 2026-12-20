"use client";

import { useEffect, useRef, useState } from "react";
import { LockClosedIcon } from "@radix-ui/react-icons";
import type { VerificationAppeals } from "../../../packages/contracts/setup";
import { LocalTime } from "./introductions";
import { Issue, Modal, Next, request, useApp } from "./shared";

const route = "safety/verification";
type Decision = "approved" | "retry_required";
type Appeal = VerificationAppeals["appeals"][number];

export function VerificationAppealsPanel() {
  const { run, write, busy } = useApp();
  const [list, setList] = useState<VerificationAppeals>();
  const [choice, setChoice] = useState<{
    appeal: Appeal;
    decision: Decision;
  }>();
  const [notice, setNotice] = useState("");
  const version = useRef(0);
  const status = useRef<HTMLParagraphElement>(null);

  function choose(
    button: HTMLButtonElement,
    appeal: Appeal,
    decision: Decision,
  ) {
    // WebKit doesn't focus a button on a pointer click. Give the native
    // dialog its actual opener so Escape returns to the selected action.
    button.focus({ preventScroll: true });
    setChoice({ appeal, decision });
  }

  // An assignment can change while the staff member is away. Require a
  // deliberate new read and never resubmit a decision after a lost reply.
  useEffect(() => {
    function clear() {
      version.current++;
      setChoice(undefined);
      setList(undefined);
      setNotice("Check your assignments again before reviewing an appeal.");
    }
    function visibility() {
      if (document.hidden) clear();
    }
    window.addEventListener("offline", clear);
    window.addEventListener("pagehide", clear);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      version.current++;
      window.removeEventListener("offline", clear);
      window.removeEventListener("pagehide", clear);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  function check(action?: typeof choice) {
    const token = ++version.current;
    setChoice(undefined);
    setList(undefined);
    setNotice("");
    run(async () => {
      try {
        const result = action
          ? await write<VerificationAppeals>(route, {
              id: action.appeal.id,
              decision: action.decision,
            })
          : await request<VerificationAppeals>(route);
        if (token !== version.current) return;
        setList(result);
        setNotice(action ? "Decision recorded." : "");
      } catch (error) {
        if (token !== version.current) return;
        if (!(error instanceof Issue) || error.status === 401) throw error;
        setNotice(
          error.status === 409 || error.status === 403
            ? "This appeal is no longer available to you. Check your assignments again."
            : action
              ? "We couldn’t confirm the decision. Check your assignments before trying again."
              : "We couldn’t load your assignments. Try again.",
        );
      } finally {
        if (token === version.current)
          requestAnimationFrame(() => status.current?.focus());
      }
    });
  }

  return (
    <section aria-labelledby="photo-appeals">
      <h2 id="photo-appeals">Photo appeals</h2>
      <p className="small">
        <LockClosedIcon aria-hidden /> Simulation only. Access is logged. This
        queue shows no photos or account details.
      </p>
      <button type="button" disabled={busy} onClick={() => check()}>
        Check assigned appeals
      </button>
      <p ref={status} role="status" tabIndex={-1}>
        {notice}{" "}
        {list &&
          (list.appeals.length === 0
            ? "No assigned photo appeals."
            : `${list.appeals.length} awaiting review.`)}
      </p>
      {list?.appeals.map((appeal, i) => (
        <article
          className="service-panel"
          key={appeal.id}
          aria-label={`Photo appeal ${i + 1}`}
        >
          <div className="kicker">
            Appeal {i + 1} · <LocalTime instant={appeal.requested_at} />
          </div>
          <h3>Capture failed</h3>
          <p>
            Choose the simulated reviewer’s finding. This only changes the photo
            check. It can’t share a photo or start a search.
          </p>
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={(e) => choose(e.currentTarget, appeal, "retry_required")}
            >
              Ask for a new capture
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={(e) => choose(e.currentTarget, appeal, "approved")}
            >
              Approve photo check
            </button>
          </div>
        </article>
      ))}
      {choice && (
        <Modal
          close={() => setChoice(undefined)}
          title={
            choice.decision === "approved"
              ? "Approve this photo check?"
              : "Request a new capture?"
          }
        >
          <p>
            Appeal received <LocalTime instant={choice.appeal.requested_at} />.
          </p>
          <p>
            {choice.decision === "approved"
              ? "The photo check will show a simulated pass. All other requirements still apply."
              : "The photo check will stay on hold until the member retries."}
          </p>
          <Next onClick={() => check(choice)}>Confirm decision</Next>
          <button
            type="button"
            className="text"
            onClick={() => setChoice(undefined)}
          >
            Cancel
          </button>
        </Modal>
      )}
    </section>
  );
}
