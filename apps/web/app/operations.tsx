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
import { LocalTime } from "./introductions";
import { Confirm, Next, request, useApp } from "./shared";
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
function ServiceControls({ value, save }: { value: Operations; save: Save }) {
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
      <div className="kicker">DC coverage · Simulation</div>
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
        Both responders are required. No real responder monitors this rehearsal.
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
          Losing either responder closes pending offers and suppresses queued
          contact. Restoring coverage still requires a separate restart.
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
      {stages[task.state]}
      {task.urgent_reason && ` · ${urgency[task.urgent_reason]}`}
      {(task.state === "open" || task.state === "appealed") && (
        <>
          {" "}
          · {task.overdue ? "Overdue since" : "Respond by"}{" "}
          <LocalTime instant={task.due_at} />
        </>
      )}
    </span>
  );
}

export function CaseActions({ task, save }: { task: Task; save: Save }) {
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
        <span>Account sanctions stay the same.</span>
      </p>
    </section>
  );
}

type PanelProps = {
  staff: "safety" | "support";
  children?: (
    tasks: Task[],
    save: Save,
    refresh: () => void,
  ) => React.ReactNode;
};
export function OperationsPanel({ staff, children }: PanelProps) {
  const [value, setValue] = useState<Operations>();
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const { busy, run, write } = useApp();
  const refresh = useCallback(() => {
    const token = ++generation.current;
    setFailed(false);
    request<Operations>("operations")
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
  const save: Save = (path, input) => {
    const token = ++generation.current;
    run(
      async () => {
        try {
          const updated = await write<Operations>(path, input);
          if (token === generation.current) setValue(updated);
        } catch (error) {
          if (token === generation.current) refresh();
          throw error;
        }
      },
      path === "operations" ? "Service decision saved" : "Case decision saved",
    );
  };
  return (
    <>
      {value ? (
        <ServiceControls key={value.revision} value={value} save={save} />
      ) : (
        <p role="status">
          {failed ? "Coverage unavailable." : "Checking service status…"}
        </p>
      )}
      <button className="text" type="button" disabled={busy} onClick={refresh}>
        Refresh service status
      </button>
      {staff === "safety" && children?.(value?.tasks ?? [], save, refresh)}
    </>
  );
}

export function MyAppeals() {
  const [data, setData] = useState<Appeals>();
  const [error, setError] = useState(false);
  const { busy, run, write } = useApp();
  useEffect(() => {
    const abort = new AbortController();
    request<Appeals>("operations/appeals", { signal: abort.signal })
      .then(setData)
      .catch(() => {
        if (!abort.signal.aborted) setError(true);
      });
    return () => abort.abort();
  }, []);
  if (error)
    return <p role="alert">Appeal status unavailable. Reload to try again.</p>;
  if (!data?.reports.length) return null;
  return (
    <section>
      <h2>Safety decisions</h2>
      <p className="small">
        You may request a review of a resolved report once. Your answers and
        private feedback stay separate.
      </p>
      {data.reports.map((report) => (
        <div key={report.id} className="case-actions">
          <p>
            Report {report.id.slice(0, 8)} · {stages[report.state]}
          </p>
          {report.state === "resolved" && (
            <button
              disabled={busy}
              type="button"
              onClick={() =>
                run(async () => {
                  setData(
                    await write<Appeals>(`operations/appeals/${report.id}`, {
                      expected_revision: report.revision,
                    }),
                  );
                }, "Appeal recorded")
              }
            >
              Appeal decision
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
