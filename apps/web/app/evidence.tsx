"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LockClosedIcon, ReloadIcon } from "@radix-ui/react-icons";
import type {
  CaseDetail,
  Cases,
  Evidence,
} from "../../../packages/contracts/evidence";
import { LocalTime } from "./introductions";
import { Modal, Next, request, useApp } from "./shared";
import {
  OperationsPanel,
  Deadline,
  CaseActions,
  type Save,
} from "./operations";
import type { Task } from "../../../packages/contracts/operations";
import { DecisionDesk } from "./fraud";
import "./evidence.css";

const concerns = {
  harassment: "Harassment",
  impersonation: "Impersonation",
  scam: "Scam",
  other: "Other safety concern",
};

const caseLabels = { ...concerns, unfamiliar_sign_in: "Unfamiliar sign-in" };

type Props = { id: string; refresh: () => Promise<void> };

function ReportForm({ id, refresh, close }: Props & { close: () => void }) {
  const { busy, run, write } = useApp();
  const [category, setCategory] = useState("");
  const [block, setBlock] = useState(false);
  const [evidence, setEvidence] = useState<Evidence>();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");

  function loadMessages() {
    run(async () => {
      setError("");
      try {
        setEvidence(await request<Evidence>(`connections/${id}/evidence`));
      } catch {
        setError(
          "Messages couldn’t load. Try again or save your report without messages.",
        );
      }
    });
  }
  function save() {
    run(
      async () => {
        setError("");
        try {
          await write("safety/reports", {
            connection_id: id,
            category,
            message_ids: selected,
            block_now: block,
          });
        } catch (error) {
          setError(
            "We couldn’t confirm your report. Try again or contact local emergency services if you’re in immediate danger.",
          );
          throw error;
        }
        close();
        await refresh();
      },
      block
        ? "Safety report saved locally. Contact blocked."
        : "Safety report saved locally.",
    );
  }

  return (
    <Modal title="Report this connection" close={close}>
      <div className="case-form">
        <p className="small">
          No one monitors this rehearsal. If you’re in immediate danger, contact
          local emergency services.
        </p>
        <label>
          Concern
          <select
            required
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Choose a category</option>
            {Object.entries(concerns).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Include messages · Optional</legend>
          <p className="small">
            Only the assigned safety responder can open the messages you select.
            The report and these copies stay on file after account deletion.
          </p>
          {evidence ? (
            evidence.messages.length ? (
              <>
                <div className="evidence-choices">
                  {evidence.messages.map((m) => (
                    <label key={m.id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(m.id)}
                        onChange={(event) => {
                          const add = event.target.checked;
                          setSelected((previous) =>
                            add
                              ? [...previous, m.id]
                              : previous.filter((item) => item !== m.id),
                          );
                        }}
                      />
                      <span>
                        <span className="small">
                          {m.mine ? "You" : "Other member"} ·{" "}
                          <LocalTime instant={m.sent_at} />
                        </span>
                        <bdi className="evidence-text">{m.text}</bdi>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="small" role="status">
                  {selected.length} selected
                </p>
              </>
            ) : (
              <p>No messages available to include.</p>
            )
          ) : (
            <button type="button" disabled={busy} onClick={loadMessages}>
              Show messages
            </button>
          )}
        </fieldset>
        <label>
          <input
            type="checkbox"
            checked={block}
            onChange={(event) => setBlock(event.target.checked)}
          />
          <span>
            <strong>Block now</strong>
            <span className="small">
              Stop contact in both directions when you save this report.
            </span>
          </span>
        </label>
        <p className="small">
          We won’t tell the other member about this report. Reporting alone
          leaves contact settings unchanged.
        </p>
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
        <Next disabled={!category} onClick={save}>
          Save safety report
        </Next>
      </div>
    </Modal>
  );
}

// Opening either dialog can disable its trigger during a request. A browser
// can then lose the return target on Escape. Restore it once the action is
// enabled again, without stealing focus from a newer interaction.
function useDialogTrigger(open: boolean, busy: boolean) {
  const trigger = useRef<HTMLButtonElement | null>(null);
  const shown = useRef(false);
  useEffect(() => {
    if (open) shown.current = true;
    else if (!busy && shown.current) {
      shown.current = false;
      if (!document.hidden && document.activeElement === document.body)
        trigger.current?.focus();
    }
  }, [open, busy]);
  return trigger;
}

export function ReportConnection({ id, refresh }: Props) {
  const [open, setOpen] = useState(false);
  const { busy } = useApp();
  const trigger = useDialogTrigger(open, busy);
  return (
    <>
      <button
        type="button"
        className="text danger"
        ref={trigger}
        disabled={busy}
        onClick={() => setOpen(true)}
      >
        Report
      </button>
      {open && (
        <ReportForm
          key={id}
          id={id}
          refresh={refresh}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function CaseMessages({
  detail,
  close,
  task,
  save,
  covered,
  refresh,
}: {
  refresh: () => void;
  covered: boolean;
  task: Task;
  save: Save;
  detail: CaseDetail;
  close: () => void;
}) {
  return (
    <Modal title={caseLabels[detail.category]} close={close}>
      <div className="case-reader">
        <p className="small">
          Submitted <LocalTime instant={detail.submitted_at} />
        </p>
        <h3>Selected messages</h3>
        {detail.messages.length ? (
          <ol>
            {detail.messages.map((item) => (
              <li key={item.position}>
                <span className="small">
                  <strong>
                    {(detail.category === "scam" ||
                      detail.category === "impersonation") &&
                      `Message ${item.position} · `}
                    {item.reporter ? "Reporter" : "Other member"}
                  </strong>{" "}
                  <LocalTime instant={item.sent_at} />
                </span>
                <bdi className="evidence-text">{item.text}</bdi>
              </li>
            ))}
          </ol>
        ) : (
          <p>No messages submitted.</p>
        )}
        <CaseActions task={task} save={save} covered={covered} />
        <DecisionDesk
          key={task.revision}
          detail={detail}
          task={task}
          refresh={refresh}
        />
        <button type="button" onClick={close}>
          Back to cases
        </button>
      </div>
    </Modal>
  );
}

export function SafetyCases() {
  const { run, busy } = useApp();
  const [value, setValue] = useState<Cases>();
  const [detail, setDetail] = useState<CaseDetail>();
  const trigger = useDialogTrigger(!!detail, busy);
  const [unavailable, setUnavailable] = useState(false);
  const token = useRef(0);
  const clearCases = useCallback(() => {
    token.current++;
    setDetail(undefined);
    setValue(undefined);
    setUnavailable(true);
  }, []);
  useEffect(() => {
    // A background tab must not retain a case preview or reopen one on return.
    const hide = () => {
      if (document.hidden) clearCases();
    };
    const version = ++token.current;
    const abort = new AbortController();
    request<Cases>("safety/cases", { signal: abort.signal })
      .then((list) => {
        if (version === token.current) setValue(list);
      })
      .catch(() => {
        if (version === token.current) setUnavailable(true);
      });
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("offline", clearCases);
    window.addEventListener("pagehide", clearCases);
    return () => {
      token.current++;
      abort.abort();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("offline", clearCases);
      window.removeEventListener("pagehide", clearCases);
    };
  }, [clearCases]);
  async function load(id?: string) {
    const version = ++token.current;
    setDetail(undefined);
    setUnavailable(false);
    try {
      if (id) {
        const result = await request<CaseDetail>(`safety/cases/${id}`);
        if (version === token.current) setDetail(result);
      } else {
        const result = await request<Cases>("safety/cases");
        if (version === token.current) setValue(result);
      }
    } catch (error) {
      if (version === token.current) clearCases();
      throw error;
    }
  }
  return (
    <>
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Restricted · Local rehearsal
      </div>
      <h1>Assigned safety cases</h1>
      <OperationsPanel
        staff="safety"
        openCase={detail?.id}
        onLostCase={clearCases}
        onAccepted={async () => {
          try {
            await load();
          } catch {
            /* Keep the acceptance receipt. Refresh cases retries only the list. */
          }
        }}
      >
        {(tasks, save, refresh, covered) => {
          const byId = new Map(tasks.map((task) => [task.id, task]));
          const assigned =
            value &&
            tasks.flatMap((task) => {
              const item = value.cases.find((c) => c.id === task.id);
              return item ? [{ item, task }] : [];
            });
          const current = detail && byId.get(detail.id);
          return (
            <>
              <p>
                Only reports assigned to you appear here. Opening the list or a
                case records your access.
              </p>
              <button
                type="button"
                onClick={() => {
                  refresh();
                  run(() => load());
                }}
                disabled={busy}
              >
                <ReloadIcon aria-hidden /> Refresh cases
              </button>
              {unavailable ? (
                <p className="note" role="status">
                  Refresh to check your current assignments.
                </p>
              ) : !assigned ? (
                <p role="status">Checking assignments…</p>
              ) : !assigned.length ? (
                <p className="note">No cases assigned.</p>
              ) : (
                <ul className="case-list">
                  {assigned.map(({ item, task }) => (
                    <li key={item.id}>
                      <div>
                        <strong>{caseLabels[item.category]}</strong>
                        <span className="small">
                          <LocalTime instant={item.submitted_at} /> ·{" "}
                          {item.id.slice(0, 8)}
                        </span>
                        <Deadline task={task} />
                      </div>
                      <button
                        type="button"
                        onClick={(event) => {
                          trigger.current = event.currentTarget;
                          refresh();
                          run(() => load(item.id));
                        }}
                        disabled={busy}
                      >
                        Open case
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {detail && current && (
                <CaseMessages
                  detail={detail}
                  refresh={refresh}
                  save={save}
                  covered={covered}
                  task={current}
                  close={() => setDetail(undefined)}
                />
              )}
            </>
          );
        }}
      </OperationsPanel>
    </>
  );
}
