"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  CheckCircledIcon,
  ExclamationTriangleIcon,
} from "@radix-ui/react-icons";
import type {
  Operations,
  Appeals,
  Task,
  Stage,
  UrgentReason,
} from "../../../packages/contracts/operations";
import { LocalTime, useCurrent } from "./introductions";
import { Confirm, Next, request, useApp } from "./shared";
import { VerificationAppealsPanel } from "./verification-appeals";
import { PrivacyInbox } from "./privacy-requests";
import { RecoveryRequests } from "./report-sign-in";
import { AdministrationPanel } from "./administration";
import "./operations.css";

const stages: Record<Stage, string> = {
  open: "Awaiting response",
  acknowledged: "Acknowledged",
  resolved: "Resolved",
  appealed: "Appeal pending",
  upheld: "Decision upheld",
  reversed: "Decision reversed",
};
const urgency: Record<UrgentReason, string> = {
  danger: "Immediate danger",
  underage: "Possible underage access",
  breach: "Suspected breach",
  removal: "Urgent image removal",
};

export type Save = (path: string, input: Record<string, unknown>) => void;
function offDuty(value: Operations) {
  return value.responder && !value[value.responder];
}
function ServiceControls({
  value,
  save,
  refresh,
}: {
  value: Operations;
  save: Save;
  refresh: () => void;
}) {
  const [primary, setPrimary] = useState(value.primary);
  const [backup, setBackup] = useState(value.backup);
  const changed = primary !== value.primary || backup !== value.backup;
  const submit = (action: string) =>
    save("operations", {
      action,
      expected_revision: value.revision,
      ...(action === "coverage" && { primary, backup }),
    });
  return (
    <div className="service-panel">
      <div className="kicker">
        {value.responder === "primary"
          ? "Primary responder"
          : value.responder === "backup"
            ? "Backup responder"
            : "DC coverage"}{" "}
        · Simulation
      </div>
      <h2>
        {value.service_open ? (
          <>
            <CheckCircledIcon aria-hidden /> Service running
          </>
        ) : (
          <>
            <ExclamationTriangleIcon aria-hidden /> Service paused
          </>
        )}
      </h2>
      <p>
        Primary {value.primary ? "available" : "absent"} · Backup{" "}
        {value.backup ? "available" : "absent"}
      </p>
      <p className="small">
        {value.primary && value.backup
          ? "New reports go to the primary responder."
          : value.primary || value.backup
            ? `The ${value.backup ? "backup" : "primary"} responder takes new and reassigned cases. Deadlines stay the same.`
            : "Reports stay private and wait for a responder. Deadlines stay the same."}{" "}
        No one monitors this simulation.
      </p>
      {!value.service_open && (
        <p role="status" className="service-state">
          {value.unresolved
            ? "A critical case needs attention. "
            : value.mode === "shutdown"
              ? "Shutdown rehearsal. "
              : value.mode === "incident"
                ? "Incident stop active. "
                : "Coverage stop active. "}
          Admissions, offers and outgoing messages are paused. Earlier chats
          remain readable. Safety and account actions stay available.
        </p>
      )}
      {!value.responder && <AdministrationPanel refreshService={refresh} />}
      {offDuty(value) ? (
        <p className="small">
          You’re off duty. Ask support to restore your coverage before reviewing
          cases.
        </p>
      ) : (
        <>
          <details>
            <summary>Manage responder coverage</summary>
            <label>
              <input
                type="checkbox"
                checked={primary}
                onChange={(e) => setPrimary(e.target.checked)}
              />
              Primary responder available
            </label>
            <label>
              <input
                type="checkbox"
                checked={backup}
                onChange={(e) => setBackup(e.target.checked)}
              />
              Backup responder available
            </label>
            <p className="small">
              Losing either responder closes pending offers and suppresses
              queued contact. Only the assigned responder can see case evidence.
              Restoring both responders still requires a separate restart.
            </p>
            <Next disabled={!changed} onClick={() => submit("coverage")}>
              Save coverage
            </Next>
          </details>
          <div className="actions">
            {value.service_open && (
              <Confirm
                label="Stop new offers"
                title="Activate the incident stop?"
                detail="Pause admissions, introductions and new messages. Pending offers close privately. Queued outreach won’t restart. Open conversations stay readable."
                action={() => submit("stop")}
              />
            )}
            {value.mode !== "shutdown" && (
              <Confirm
                label="Pause admissions and outreach"
                title="Rehearse a service shutdown?"
                detail="Withdraw all pending offers and stop admissions, new messages and routine alerts. Keep chat history, reporting, blocking and deletion available. No payments or profile transfers occur."
                action={() => submit("shutdown")}
              />
            )}
            {!value.service_open &&
              value.primary &&
              value.backup &&
              !value.unresolved && (
                <Confirm
                  label="Restore service"
                  title="Restore the local service?"
                  detail="Resume admissions and new activity. Closed offers and suppressed outreach stay closed. Confirm both responders are available."
                  action={() => submit("resume")}
                />
              )}
          </div>
        </>
      )}
      {value.last_change && (
        <p className="small">
          Last decision · <LocalTime instant={value.last_change} />
        </p>
      )}
    </div>
  );
}

export function Deadline({ task, id }: { task: Task; id?: string }) {
  return (
    <span id={id} className={task.overdue ? "danger" : "small"}>
      {task.challenge_open ? "Member appeal" : stages[task.state]}
      {task.urgent_reason && ` · ${urgency[task.urgent_reason]}`}
      {(task.challenge_open ||
        task.state === "open" ||
        task.state === "appealed") && (
        <>
          {" "}
          · {task.overdue ? "Overdue since" : "Respond by"}{" "}
          <LocalTime instant={task.due_at} />
        </>
      )}
    </span>
  );
}

export function CaseActions({
  task,
  save,
  covered,
}: {
  task: Task;
  save: Save;
  covered: boolean;
}) {
  const [reason, setReason] = useState<UrgentReason | "">("");
  const { busy } = useApp();
  const summary = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const revision = useRef(task.revision);
  // A saved decision can remove the focused button. The page status region
  // is inert behind this dialog, so focus the updated result here.
  useEffect(() => {
    if (busy || revision.current === task.revision) return;
    revision.current = task.revision;
    heading.current?.focus();
  }, [busy, task.revision]);
  const submit = (action: string) =>
    save(`operations/cases/${task.id}`, {
      action,
      expected_revision: task.revision,
      ...(action === "urgent" && { reason }),
    });
  return (
    <section className="case-actions">
      <h3 ref={heading} tabIndex={-1} aria-describedby={summary}>
        Case status
      </h3>
      <Deadline id={summary} task={task} />
      {task.state === "open" && (
        <Next onClick={() => submit("acknowledge")}>Acknowledge</Next>
      )}
      {!task.urgent_reason && ["open", "acknowledged"].includes(task.state) && (
        <details>
          <summary>Escalate a serious incident</summary>
          <label>
            Reason
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as UrgentReason)}
            >
              <option value="">Choose a reason</option>
              {(Object.keys(urgency) as UrgentReason[]).map((key) => (
                <option key={key} value={key}>
                  {urgency[key]}
                </option>
              ))}
            </select>
          </label>
          <p className="small">
            This stops admissions, releases and outgoing messages. Pending
            offers close. The simulated response deadline moves to within one
            hour.
          </p>
          <Next disabled={!reason} onClick={() => submit("urgent")}>
            Mark urgent
          </Next>
        </details>
      )}
      {task.state === "acknowledged" && (
        <button type="button" disabled={busy} onClick={() => submit("resolve")}>
          Resolve case
        </button>
      )}
      {task.state === "appealed" && (
        <div className="actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => submit("uphold")}
          >
            Uphold decision
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => submit("reverse")}
          >
            Reverse decision
          </button>
        </div>
      )}
      <p className="small case-effects">
        <strong>Case decisions are recorded.</strong>
        <span>No messages are sent.</span>
        <span>Case status alone doesn’t change account access.</span>
      </p>
      {["open", "acknowledged", "appealed"].includes(task.state) && (
        <div className="case-handoff">
          {task.handoff_pending ? (
            <>
              <p role="status">
                <strong>Handoff offered</strong>
              </p>
              <p className="small">
                You’re responsible until the other responder accepts. The
                deadline stays the same.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => submit("cancel")}
              >
                Cancel handoff
              </button>
            </>
          ) : covered ? (
            <>
              <p className="small">
                The next responder sees the case only after accepting. The
                deadline stays the same.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => submit("handoff")}
              >
                Offer handoff
              </button>
            </>
          ) : (
            <p className="small">Handoffs need a second responder on duty.</p>
          )}
        </div>
      )}
    </section>
  );
}

type PanelProps = {
  staff: "safety" | "support";
  openCase?: string;
  onLostCase?: () => void;
  onAccepted?: () => Promise<void>;
  children?: (
    tasks: Task[],
    save: Save,
    refresh: () => void,
    covered: boolean,
  ) => React.ReactNode;
};
export function OperationsPanel({
  staff,
  children,
  openCase,
  onLostCase,
  onAccepted,
}: PanelProps) {
  const [value, setValue] = useState<Operations>();
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const { busy, run, write } = useApp();
  const refresh = useCallback(() => {
    const token = ++generation.current;
    setFailed(false);
    request<Operations>("operations", { signal: AbortSignal.timeout(8000) })
      .then((result) => {
        if (token === generation.current) setValue(result);
      })
      .catch(() => {
        if (token === generation.current) {
          setValue(undefined);
          setFailed(true);
        }
      });
  }, []);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        generation.current++;
        setValue(undefined);
      } else refresh();
    };
    refresh();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      generation.current++;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);
  // Shifts can expire and handoffs can arrive while the panel is open.
  // Refresh assignments without copying selected messages again.
  useEffect(() => {
    if (openCase && !value?.tasks?.some((t) => t.id === openCase)) {
      onLostCase?.();
      return;
    }
    if (busy || !value) return;
    const timer = setTimeout(refresh, 3500);
    return () => clearTimeout(timer);
  }, [busy, value, openCase, onLostCase, refresh]);
  const save: Save = (path, input) => {
    const token = ++generation.current;
    run(
      async () => {
        try {
          const updated = await write<Operations>(path, input);
          if (token === generation.current) {
            setValue(updated);
            if (input.action === "accept") await onAccepted?.();
          }
        } catch (error) {
          if (token === generation.current) refresh();
          throw error;
        }
      },
      path === "operations"
        ? "Service decision saved"
        : input.action === "accept"
          ? "Handoff accepted"
          : "Case decision saved",
    );
  };
  return (
    <>
      {value?.incoming?.map(({ id, revision, due_at }) => (
        <div className="note" key={id}>
          <h2 id={`incoming-${id}`}>Pending handoff</h2>
          <p id={`due-${id}`}>
            Case {id.slice(0, 8)} · Due <LocalTime instant={due_at} />
          </p>
          <p className="small">
            Accept responsibility to open the case. The deadline stays the same.
          </p>
          <button
            type="button"
            aria-describedby={`due-${id}`}
            disabled={busy}
            onClick={() =>
              save(`operations/cases/${id}`, {
                action: "accept",
                expected_revision: revision,
              })
            }
          >
            Accept handoff
          </button>
        </div>
      ))}
      {value ? (
        <ServiceControls
          key={`${value.revision}:${value.primary}:${value.backup}`}
          value={value}
          save={save}
          refresh={refresh}
        />
      ) : (
        <p role="status">
          {failed ? "Coverage unavailable." : "Checking service status…"}
        </p>
      )}
      <button className="text" type="button" disabled={busy} onClick={refresh}>
        Refresh service status
      </button>
      {value?.tasks &&
        children?.(value.tasks, save, refresh, value.primary && value.backup)}
      {staff === "support" && value && (
        <>
          <RecoveryRequests />
          <PrivacyInbox />
        </>
      )}
      {staff === "safety" && value && !offDuty(value) && (
        <>
          <VerificationAppealsPanel />
          {value.responder === (value.primary ? "primary" : "backup") && (
            <ImageReceipts />
          )}
        </>
      )}
    </>
  );
}

// Separate, explicit and audited. Never fetch this list with general cases.
function ImageReceipts() {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Restricted image receipts">
      <h2>Image reporting receipts</h2>
      <p className="small">
        On-call safety only. Each check is recorded. Reports go to a simulated
        destination.
      </p>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide receipts" : "Check reporting status"}
      </button>
      {open && <ReceiptList />}
    </section>
  );
}

function ReceiptList() {
  type Inbox = Awaited<
    ReturnType<
      typeof import("../../../packages/db/image-screening").imageSafetyReceipts
    >
  >;
  const { value, refresh, fallback } = useCurrent<Inbox | null>(
    null,
    "safety/images",
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (fallback) return fallback;
  if (!value) return <p role="status">Checking…</p>;
  if (!value.receipts.length) return <p>No receipts.</p>;
  return (
    <ul>
      {value.receipts.map((item) => (
        <li key={item.id}>
          {item.status === "reported"
            ? "Simulated report received"
            : "Queued for simulated delivery"}{" "}
          · <LocalTime instant={item.recorded_at} />
        </li>
      ))}
    </ul>
  );
}

export function MyAppeals() {
  const { busy, run, write } = useApp();
  const { value, refresh, change, fallback } = useCurrent<Appeals | null>(
    null,
    "operations/appeals",
  );
  const appealed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (busy) return;
    // Covers first load, a new report here or from a connection, and
    // actions in another session while this tab was busy.
    void refresh();
    if (appealed.current) {
      document.getElementById(`report-${appealed.current}`)?.focus();
      appealed.current = undefined;
    }
  }, [busy, refresh]);

  return (
    <section aria-labelledby="my-reports">
      <h2 className="safety-focus" id="my-reports" tabIndex={-1}>
        Your reports
      </h2>
      {fallback ??
        (!value ? (
          <p role="status">Checking report status…</p>
        ) : !value.reports.length ? (
          <p className="small">No safety reports on file.</p>
        ) : (
          <>
            <p className="small">
              Only your receipts and status appear here. No one monitors this
              rehearsal.
            </p>
            {value.reports.map((report) => (
              <div key={report.id} className="safety-entry">
                <h3
                  className="safety-focus"
                  id={`report-${report.id}`}
                  tabIndex={-1}
                  aria-live={report.state === "appealed" ? "off" : "polite"}
                  aria-atomic="true"
                >
                  <span>Receipt {report.id.slice(0, 8)}</span>
                  {stages[report.state]}
                </h3>
                {report.state === "resolved" && (
                  <>
                    <p className="small">
                      You can ask for one review of this decision.
                    </p>
                    <button
                      disabled={busy}
                      type="button"
                      aria-describedby={`report-${report.id}`}
                      onClick={() =>
                        run(async () => {
                          await change(() =>
                            write<Appeals>(`operations/appeals/${report.id}`, {
                              expected_revision: report.revision,
                            }),
                          );
                          appealed.current = report.id;
                        })
                      }
                    >
                      Appeal decision
                    </button>
                  </>
                )}
                {(report.state === "upheld" || report.state === "reversed") && (
                  <p className="small">
                    The appeal is complete. Your block settings stay the same.
                  </p>
                )}
              </div>
            ))}
          </>
        ))}
    </section>
  );
}
