"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckCircledIcon,
  EnvelopeClosedIcon,
  LockClosedIcon,
  MobileIcon,
} from "@radix-ui/react-icons";
import type {
  AccessView,
  ContactChannel,
} from "../../../packages/contracts/account-access";
import { LocalTime, useCurrent } from "./introductions";
import { ReportSignIn } from "./report-sign-in";
import { Issue, Modal, Next, useApp } from "./shared";
import "./account-access.css";

type Close = { close: () => void };
type Proof = { proof: string };
type Request = { attempt: string };
const recoveryPath = "me/recovery";
const contactPath = "me/contact";
const sessionsPath = "me/sessions";

// The page's status area is inert behind a modal. Move focus to the result
// of each action here, including retries after a stale or lost reply.
function focusStep(current: HTMLHeadingElement | null) {
  current?.closest("dialog")?.scrollTo(0, 0);
  current?.focus({ preventScroll: true });
}
function Step({ title }: { title: string }) {
  return (
    <h3 key={title} className="access-step" tabIndex={-1} ref={focusStep}>
      {title}
    </h3>
  );
}

function useAction() {
  const { run, write, busy } = useApp();
  const [error, setError] = useState<"unavailable" | "interrupted" | "stale">();
  function perform(work: () => Promise<void>) {
    run(async () => {
      try {
        await work();
      } catch (issue) {
        setError(
          issue instanceof Issue && issue.code === "STALE"
            ? "stale"
            : issue instanceof Issue && issue.status === 409
              ? "unavailable"
              : "interrupted",
        );
      }
    });
  }
  function failure(reset: () => void) {
    if (!error) return null;
    return (
      <>
        <Step
          title={
            error === "stale"
              ? "Your devices have changed"
              : error === "unavailable"
                ? "This request is no longer available"
                : "We couldn’t confirm the result"
          }
        />
        <p role="alert">
          {error === "stale"
            ? "Review the current devices before signing one out."
            : error === "unavailable"
              ? "The link may have expired or been used. Start again to get a fresh check."
              : "Check your connection and reload to see what was saved before trying again."}
        </p>
        {error === "interrupted" && (
          <Next onClick={() => location.reload()}>Reload</Next>
        )}
        <button
          type="button"
          onClick={() => {
            setError(undefined);
            reset();
          }}
        >
          Start over
        </button>
      </>
    );
  }
  return { perform, write, busy, failure };
}

type RecoveryStep =
  | { step: "choose" | "review" }
  | ({ step: "inbox" } & Request)
  | ({ step: "confirm" } & Request & Proof);

function Recover({ close }: Close) {
  const { perform, write, busy, failure } = useAction();
  const [actor, setActor] = useState("A");
  const [flow, setFlow] = useState<RecoveryStep>({ step: "choose" });
  const picker = useRef<HTMLSelectElement>(null);
  const reset = () => {
    setFlow({ step: "choose" });
    requestAnimationFrame(() => picker.current?.focus());
  };
  const problem = failure(reset);
  if (problem) return problem;
  if (flow.step === "review") {
    return (
      <>
        <Step title="Review requested" />
        <p>
          If this account is eligible, the request will go to a reviewer. This
          step won’t sign you in.
        </p>
        <p className="small">
          No one monitors this simulation. Nothing was sent outside Shero.
        </p>
        <Next onClick={close}>Done</Next>
      </>
    );
  }
  if (flow.step === "confirm") {
    return (
      <>
        <Step title="Sign in on this device?" />
        <p>
          Using this link signs out all other devices. Your choices about
          sharing and search stay as you left them.
        </p>
        <Next
          onClick={() =>
            perform(async () => {
              await write(recoveryPath, {
                action: "redeem",
                attempt: flow.attempt,
                proof: flow.proof,
              });
              // A signed-out visitor may already be at /me. A hash-only
              // navigation would leave the old session token in memory.
              history.replaceState(null, "", "/me#access");
              location.reload();
            })
          }
        >
          Recover and sign in
        </Next>
        <button type="button" className="text" disabled={busy} onClick={close}>
          Cancel
        </button>
      </>
    );
  }
  if (flow.step === "inbox") {
    return (
      <>
        <Step title="Check your simulated inbox" />
        <p>
          If there’s an eligible account, a private link will be available for
          10 minutes. You can use it once.
        </p>
        <Next
          onClick={() =>
            perform(async () => {
              const { proof } = await write<Proof>(recoveryPath, {
                action: "inbox",
                attempt: flow.attempt,
                actor,
              });
              setFlow({ step: "confirm", attempt: flow.attempt, proof });
            })
          }
        >
          Open simulated link
        </Next>
        <p className="small">
          Lost access to your usual contact? You can request a review without
          signing in.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            perform(async () => {
              await write(recoveryPath, {
                action: "review",
                attempt: flow.attempt,
              });
              setFlow({ step: "review" });
            })
          }
        >
          Request human review
        </button>
      </>
    );
  }
  return (
    <>
      <p>
        Choose a fictional account to try the recovery steps. No email or text
        will be sent.
      </p>
      <label>
        Fictional member
        <select
          ref={picker}
          disabled={busy}
          value={actor}
          onChange={(e) => setActor(e.target.value)}
        >
          {Array.from("ABCDEFGHIJK").map((id) => (
            <option key={id} value={id}>
              Member {id}
            </option>
          ))}
        </select>
      </label>
      <Next
        onClick={() =>
          perform(async () => {
            const { attempt } = await write<Request>(recoveryPath, {
              action: "request",
              actor,
            });
            setFlow({ step: "inbox", attempt });
          })
        }
      >
        Request recovery link
      </Next>
      <button type="button" className="text" disabled={busy} onClick={close}>
        Cancel
      </button>
    </>
  );
}

type Change =
  | ({
      step: "current" | "replacement";
      replacement: string;
      channel: ContactChannel;
    } & Request)
  | { step: "revoke"; device?: AccessView["sessions"][number] }
  | { step: "done"; title: string; message: string };

function Activity({
  entries,
}: {
  entries: Array<{ at: string; event: string; channel?: ContactChannel }>;
}) {
  // Distinct sign-ins can share an instant on the simulated clock.
  const repeats = new Map<string, number>();
  return (
    <ul className="access-list">
      {entries.map(({ event, at, channel }) => {
        const action = channel
          ? `${channel === "email" ? "Email" : "Phone"} · ${event}`
          : event;
        const key = `${at}-${action}`;
        const count = (repeats.get(key) ?? 0) + 1;
        repeats.set(key, count);
        return (
          <li key={`${key}-${count}`}>
            {action}
            <LocalTime instant={at} />
          </li>
        );
      })}
    </ul>
  );
}
function Manage({
  value,
  change,
  close,
}: Close & {
  value: AccessView;
  change: (work: () => Promise<AccessView>) => Promise<void>;
}) {
  const [flow, setFlow] = useState<Change>();
  const { busy, write, perform, failure } = useAction();
  const summary = useRef<HTMLParagraphElement>(null);
  const back = () => {
    setFlow(undefined);
    requestAnimationFrame(() => summary.current?.focus());
  };
  const problem = failure(back);
  if (problem) return problem;
  if (flow?.step === "done")
    return (
      <>
        <div className="kicker">
          <CheckCircledIcon aria-hidden /> Confirmed
        </div>
        <Step title={flow.title} />
        <p>{flow.message}</p>
        <Next onClick={back}>Done</Next>
      </>
    );
  const cancel = (
    <button type="button" className="text" onClick={back} disabled={busy}>
      Cancel
    </button>
  );
  if (flow?.step === "revoke") {
    const { device } = flow;
    return (
      <>
        {device && <div className="kicker">Other device</div>}
        <Step
          title={
            device ? "Sign out this device?" : "Sign out all other devices?"
          }
        />
        {device && (
          <p className="access-summary">
            <strong>{device.device}</strong>
            <LocalTime instant={device.started_at} />
          </p>
        )}
        <p>
          You’ll stay signed in here.{" "}
          {device ? "That device will" : "Other devices will"} need to sign in
          again.
        </p>
        <Next
          onClick={() =>
            perform(async () => {
              await change(() =>
                write<AccessView>(
                  sessionsPath,
                  device
                    ? { action: "revoke", id: device.id }
                    : { action: "revoke_others" },
                ),
              );
              setFlow({
                step: "done",
                title: device
                  ? "Device signed out"
                  : "Other devices signed out",
                message:
                  "This session stays active. Check sign-in history for anything unfamiliar.",
              });
            })
          }
        >
          Confirm sign-out
        </Next>
        {cancel}
      </>
    );
  }
  if (flow) {
    const { channel, attempt, step, replacement } = flow;
    const current = step === "current";
    return (
      <>
        <div className="kicker">Step {current ? 1 : 2} of 2 · Simulation</div>
        <Step
          title={
            current
              ? `Check your current ${channel}`
              : `Verify your new ${channel}`
          }
        />
        <p ref={summary} className="access-summary">
          <span className="small">
            {current ? "Current" : "New"} {channel}
          </span>
          <strong>{current ? value.contacts[channel] : replacement}</strong>
        </p>
        <p>
          {current
            ? "Open the simulated verification link for your current contact. Your details won’t change yet."
            : "Using the simulated link replaces your contact and signs out other devices."}
        </p>
        <p className="small">
          {current
            ? "Complete both checks within 10 minutes. No real message is sent."
            : "The previous contact gets a simulated notice without your new details."}
        </p>
        <Next
          onClick={() =>
            perform(async () => {
              const { proof } = await write<Proof>(contactPath, {
                action: "inbox",
                attempt,
                step,
              });
              // Closing or hiding the dialog while the simulated inbox is
              // loading must never continue into a verification or a change.
              if (!summary.current?.isConnected || document.hidden) return;
              if (current) {
                await write(contactPath, { action: "verify", attempt, proof });
                setFlow({ ...flow, step: "replacement" });
              } else {
                await change(() =>
                  write<AccessView>(contactPath, {
                    action: "confirm",
                    attempt,
                    proof,
                  }),
                );
                setFlow({
                  step: "done",
                  title:
                    channel === "email" ? "Email changed" : "Phone changed",
                  message:
                    "Your new contact is verified. It’s private, and your other devices are signed out.",
                });
              }
            })
          }
        >
          {current ? `Confirm current ${channel}` : `Verify new ${channel}`}
        </Next>
        {cancel}
      </>
    );
  }
  const other = value.sessions.filter((s) => !s.current);
  return (
    <>
      <p ref={summary} tabIndex={-1} className="small access-step">
        These fictional contacts stay private. No real messages are sent.
      </p>
      <div className="access-contacts">
        {(["email", "phone"] as const).map((channel) => (
          <button
            key={channel}
            type="button"
            aria-label={`Change ${channel}`}
            aria-describedby={`masked-${channel}`}
            disabled={busy}
            onClick={() =>
              perform(async () => {
                const { attempt, replacement } = await write<
                  Request & { replacement: string }
                >(contactPath, { action: "start", channel });
                setFlow({ step: "current", channel, attempt, replacement });
              })
            }
          >
            {channel === "email" ? (
              <EnvelopeClosedIcon aria-hidden />
            ) : (
              <MobileIcon aria-hidden />
            )}
            <span>
              Change {channel}
              <span id={`masked-${channel}`} className="small">
                {value.contacts[channel]}
              </span>
            </span>
            <ArrowRightIcon aria-hidden />
          </button>
        ))}
      </div>
      <h3>Active devices</h3>
      <ul className="access-list">
        {value.sessions.map((device, index) => (
          <li key={device.id}>
            <div id={`session-${index}`}>
              <strong>{device.device}</strong>
              {device.current && (
                <span className="access-here">This device</span>
              )}
              <LocalTime instant={device.started_at} />
            </div>
            {!device.current && (
              <button
                type="button"
                aria-describedby={`session-${index}`}
                disabled={busy}
                onClick={() => setFlow({ step: "revoke", device })}
              >
                Sign out device
              </button>
            )}
          </li>
        ))}
      </ul>
      {other.length > 0 && (
        <button
          type="button"
          className="text danger"
          disabled={busy}
          onClick={() => setFlow({ step: "revoke" })}
        >
          Sign out other devices
        </button>
      )}
      <h3>Sign-in history</h3>
      <Activity entries={value.history} />
      <ReportSignIn />
      {value.notices.length > 0 && (
        <>
          <h3>Simulated notices</h3>
          <Activity entries={value.notices} />
        </>
      )}
      <Next onClick={close}>Done</Next>
    </>
  );
}

function Devices({ close }: Close) {
  const { value, refresh, change, fallback } = useCurrent<AccessView | null>(
    null,
    sessionsPath,
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return (
    fallback ??
    (value ? (
      <Manage value={value} change={change} close={close} />
    ) : (
      <p role="status">Checking active devices…</p>
    ))
  );
}

export function AccessButton({ recovery = false }: { recovery?: boolean }) {
  const { busy } = useApp();
  const [open, setOpen] = useState(!recovery && location.hash === "#access");
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const restore = useRef(false);
  useEffect(() => {
    if (open) restore.current = true;
    else if (!busy && restore.current) {
      restore.current = false;
      if (document.activeElement === document.body) trigger.current?.focus();
    }
  }, [open, busy]);
  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        disabled={busy}
        className={recovery ? "text" : "access-entry"}
        onClick={() => setOpen(true)}
      >
        <LockClosedIcon aria-hidden />
        {recovery ? "Recover account" : "Sign-in and devices"}
        {!recovery && <ArrowRightIcon aria-hidden />}
      </button>
      {open && (
        <Modal
          title={recovery ? "Recover your account" : "Sign-in and devices"}
          close={close}
        >
          <div className="access-content">
            {recovery ? <Recover close={close} /> : <Devices close={close} />}
          </div>
        </Modal>
      )}
    </>
  );
}
