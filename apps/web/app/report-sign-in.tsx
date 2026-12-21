"use client";

import { useEffect, useRef, useState } from "react";
import type { RecoveryQueue } from "../../../packages/db/recovery-review";
import { LocalTime, useCurrent } from "./introductions";
import { useApp } from "./shared";

export function ReportSignIn() {
  const { busy, write, run } = useApp();
  const [step, setStep] = useState<"ready" | "confirm" | "failed" | "sent">(
    "ready",
  );
  const focus = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (step !== "ready") focus.current?.focus();
  }, [step]);
  if (step === "ready")
    return (
      <button
        type="button"
        className="text"
        ref={trigger}
        disabled={busy}
        onClick={() => setStep("confirm")}
      >
        Report unfamiliar activity
      </button>
    );
  if (step === "sent")
    return (
      <p role="status" className="note" tabIndex={-1} ref={focus}>
        Report saved. You can follow it in the Safety Center. Sign out any
        device you don’t recognize.
      </p>
    );
  return (
    <div>
      <p className="small" ref={focus} tabIndex={-1}>
        Report an unfamiliar sign-in? The assigned safety responder receives the
        category only. No contact details, device history or messages are
        attached. Nobody monitors this demo.
      </p>
      {step === "failed" && (
        <p role="alert">
          We couldn’t confirm the report. Try again here to check the same
          request.
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              try {
                await write("safety/reports", {
                  category: "unfamiliar_sign_in",
                });
                setStep("sent");
              } catch {
                setStep("failed");
              }
            })
          }
        >
          {step === "failed" ? "Try report again" : "Report sign-in"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setStep("ready");
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        >
          Cancel report
        </button>
      </div>
    </div>
  );
}

export function RecoveryRequests() {
  const { busy, write, run } = useApp();
  const { value, refresh, change, fallback } = useCurrent<RecoveryQueue | null>(
    null,
    "operations/recovery",
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (fallback) return fallback;
  if (!value?.requests.length) return null;
  return (
    <section aria-labelledby="recovery-queue">
      <h2 id="recovery-queue">Account recovery requests</h2>
      <p>
        These members lost access to their usual contact. Review records receipt
        only. It cannot change a contact, grant access or send a message.
      </p>
      <ul className="settings-list">
        {value.requests.map(({ id, requested_at }) => (
          <li key={id}>
            <p id={`recovery-${id}`}>
              Request {id.slice(0, 8)} · <LocalTime instant={requested_at} />
            </p>
            <button
              type="button"
              aria-describedby={`recovery-${id}`}
              disabled={busy}
              onClick={() =>
                run(
                  () =>
                    change(() =>
                      write<RecoveryQueue>("operations/recovery", { id }),
                    ),
                  "Review recorded. Access is unchanged.",
                )
              }
            >
              Mark reviewed
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
