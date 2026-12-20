"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LockClosedIcon } from "@radix-ui/react-icons";
import type { Report, ReportPreview } from "../../../packages/contracts/report";
import { SpokenCorrection } from "./voice";
import {
  useApp,
  request,
  Next,
  Confirm,
  Issue,
  focusHeading,
  keepSubmitVisible,
} from "./shared";

import "./reflection.css";

const stages: Record<Report["state"], string> = {
  queued: "Your answers are saved. Your reflection is queued.",
  assembling: "Gathering your answers.",
  drafting: "Writing your reflection.",
  checking: "Checking details against your answers.",
  ready: "Your private reflection is ready.",
  failed:
    "We couldn’t finish your reflection. Your saved answers are still here.",
  timed_out: "This attempt timed out. Your saved answers are still here.",
};

type Access = "current" | "checking" | "hidden" | "offline" | "unavailable";

function useReport(initial: Report | null) {
  const [report, setReport] = useState(initial);
  const [status, setStatus] = useState<Access>("current");
  const { busy } = useApp();
  // A private draft may have expired or been withdrawn while this tab
  // was away. Hide it until we have checked the owner's current revision.
  const recheck = useCallback(() => {
    setStatus(
      document.hidden ? "hidden" : navigator.onLine ? "checking" : "offline",
    );
  }, []);
  useEffect(() => {
    if (document.hidden || !navigator.onLine) recheck();
    window.addEventListener("online", recheck);
    window.addEventListener("offline", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      window.removeEventListener("online", recheck);
      window.removeEventListener("offline", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [recheck]);

  useEffect(() => {
    if (busy || status === "hidden" || status === "offline") return;
    // One outstanding request at a time. Never let an old response
    // overwrite a local edit or reveal content after a disconnect.
    const controller = new AbortController();
    const { signal } = controller;
    const interval = report?.next_action === "wait" ? 1000 : 10000;
    let timer: number;
    const check = async () => {
      if (document.hidden || !navigator.onLine) return;
      try {
        const current = await request<Report | null>("me/report", { signal });
        if (!signal.aborted && !document.hidden && navigator.onLine) {
          setReport(current);
          setStatus("current");
        }
      } catch {
        if (!signal.aborted) setStatus("unavailable");
      } finally {
        if (!signal.aborted) timer = window.setTimeout(check, interval);
      }
    };
    if (status === "checking") void check();
    else timer = window.setTimeout(check, interval);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [busy, status, report?.next_action]);
  return { report, setReport, status, recheck };
}

function Progress({
  report,
  status,
}: {
  report: Report | null;
  status: Access;
}) {
  return (
    <div role="status">
      {status === "checking" || status === "hidden" ? (
        <p>Checking your latest report…</p>
      ) : status === "offline" ? (
        <p>We can’t check your report. Reconnect to see the latest version.</p>
      ) : status === "unavailable" ? (
        <p>We can’t check your report right now. We’ll try again.</p>
      ) : report ? (
        <div data-testid="report-state" data-state={report.state}>
          {report.source_changed && (
            <p>An answer changed. We’ve hidden the previous draft.</p>
          )}
          <p>
            {report.next_action === "budget_hold"
              ? "The rehearsal spending limit has paused private reflections. Your saved review is still available."
              : report.content?.edited
                ? "Your private reflection edit is saved."
                : stages[report.state]}
          </p>
          {report.delayed && (
            <p>
              This is taking longer than expected. Your review is ready and you
              can leave.
            </p>
          )}
        </div>
      ) : (
        <p>No private reflection on file.</p>
      )}
    </div>
  );
}

export function ReportStatus({ initial }: { initial: Report | null }) {
  const { report, status } = useReport(initial);
  return (
    <section className="note">
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Private reflection
      </div>
      <Progress report={report} status={status} />
      {status === "current" && report?.next_action === "wait" && (
        <p className="small">
          Shero is preparing this separately. You can review or change your
          answers now.
        </p>
      )}
      {report && (
        <div className="row report-actions">
          {status === "current" && report.next_action === "wait" && (
            <a className="text" href="/me#alerts">
              Optional ready alert
            </a>
          )}
          <a className="text" href="/report">
            My report
          </a>
        </div>
      )}
    </section>
  );
}

type Command = (action: () => Promise<void>) => void;

function Editor({
  report,
  current,
  command,
  update,
  voice,
  grant,
}: {
  report: Report;
  current: boolean;
  command: Command;
  update: (result: Report | null) => void;
  voice: boolean;
  grant: () => void;
}) {
  const { write, busy } = useApp();
  const [text, setText] = useState<string>();
  const [preview, setPreview] = useState<ReportPreview>();
  const [expired, setExpired] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const editing = text !== undefined;
  const draftVersion = useRef(0);
  const expected_report_revision = report.report_revision;
  const content = report.content;

  useEffect(() => {
    if (!current) {
      // Preserve typed text only in this keyed component, in memory.
      // Never resume a confirmation after an interruption.
      draftVersion.current++;
      setPreview(undefined);
    } else if (editing) {
      if (preview) {
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView({ block: "start" });
      } else field.current?.focus();
    }
  }, [current, editing, preview]);

  function revise(value?: string) {
    draftVersion.current++;
    setExpired(false);
    setText(value);
    setPreview(undefined);
  }

  function confirm(draft: ReportPreview) {
    command(async () => {
      try {
        const result = await write<Report | null>(
          `me/report/edits/${draft.edit_id}/confirm`,
          { expected_report_revision },
        );
        update(result);
      } catch (error) {
        if (!(error instanceof Issue && error.code === "PREVIEW_UNAVAILABLE"))
          throw error;
        setExpired(true);
        setPreview(undefined);
      }
    });
  }

  if (!current || !content) return null;
  return (
    <>
      <p className="small">
        This private draft may use answers you haven’t confirmed. It never
        changes matching or your portrait.
      </p>
      {content.quote && (
        <section>
          <div className="kicker">Your words · Exact quote</div>
          <blockquote>“{content.quote}”</blockquote>
        </section>
      )}
      <section>
        <h2 tabIndex={-1} ref={heading} id="reflection-observation">
          {preview
            ? "Check your edit"
            : content.edited
              ? "Your edit"
              : "What I heard"}
        </h2>
        {text === undefined ? (
          <>
            <p>{content.observation}</p>
            <button
              ref={trigger}
              type="button"
              onClick={() => revise(content.observation)}
            >
              Edit reflection
            </button>
          </>
        ) : (
          <>
            {preview ? (
              <>
                <dl className="reflection-changes">
                  <dt>Before</dt>
                  <dd>{preview.before}</dd>
                  <dt>After</dt>
                  <dd>{preview.after}</dd>
                </dl>
                <p className="small">
                  <LockClosedIcon aria-hidden /> Only you see this edit. Your
                  matching choices and introduction stay the same.
                </p>
                <Next onClick={() => confirm(preview)}>
                  Confirm reflection edit
                </Next>
              </>
            ) : (
              <>
                <SpokenCorrection
                  reflection
                  voice={voice}
                  draft={text}
                  grant={grant}
                  apply={(value) => {
                    revise(value);
                    field.current?.focus();
                  }}
                />
                <form
                  ref={keepSubmitVisible}
                  className="correction-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const version = draftVersion.current;
                    command(async () => {
                      const result = await write<ReportPreview>(
                        "me/report/edits/preview",
                        { expected_report_revision, text },
                      );
                      if (version === draftVersion.current) setPreview(result);
                    });
                  }}
                >
                  {expired && (
                    <p className="small" role="status">
                      That preview expired. Check your text and preview it
                      again.
                    </p>
                  )}
                  <label>
                    Private observation
                    <textarea
                      ref={field}
                      rows={4}
                      value={text}
                      maxLength={500}
                      aria-describedby="observation-guide"
                      onChange={(e) => revise(e.target.value)}
                    />
                  </label>
                  <Next
                    type="submit"
                    disabled={
                      !text.trim() || text.trim() === content.observation
                    }
                  >
                    Preview edit
                  </Next>
                  <p id="observation-guide" className="small">
                    Use simple fictional phrases about plans, timing or
                    weekends. Try “I like a quiet start to the weekend.”
                  </p>
                </form>
              </>
            )}
            <div className="row correction-actions">
              {preview && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => revise(text)}
                >
                  Revise
                </button>
              )}
              <button
                type="button"
                disabled={!!preview && busy}
                onClick={() => {
                  revise();
                  requestAnimationFrame(() => trigger.current?.focus());
                }}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </section>
      <section>
        <h2>Worth considering</h2>
        <p>{content.question}</p>
      </section>
    </>
  );
}

export function Reflection({
  initial,
  voice,
}: {
  initial: Report | null;
  voice: boolean;
}) {
  const [allowed, setAllowed] = useState(voice);
  const { report, setReport, status, recheck } = useReport(initial);
  const { run, write } = useApp();
  const current = status === "current";
  const command: Command = (action) =>
    run(async () => {
      try {
        await action();
      } catch (error) {
        if (
          !(error instanceof Issue) ||
          !["STALE_REPORT", "REPORT_PERMISSION_REQUIRED", "OFFLINE"].includes(
            error.code,
          )
        )
          throw error;
        recheck();
        focusHeading();
      }
    });
  return (
    <div className="reflection">
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Only you
      </div>
      <h1 tabIndex={-1}>My report</h1>
      <Progress report={report} status={status} />
      {status === "unavailable" && (
        <button type="button" onClick={recheck}>
          Check again
        </button>
      )}
      {current && report && !report.content && (
        <section className="note">
          <h2>
            {report.next_action === "wait"
              ? "While you wait"
              : "Your saved answers"}
          </h2>
          <p>
            This reflection is separate from your search. You can check your
            answers or finish setup now.
          </p>
          {report.next_action === "retry" && (
            <Next
              onClick={() =>
                command(async () => {
                  setReport(
                    await write<Report>("me/report/retry", {
                      report_revision: report.report_revision,
                      attempt: report.attempt,
                    }),
                  );
                  focusHeading();
                })
              }
            >
              Retry
            </Next>
          )}
          <div className="row report-actions">
            <a className="text" href="/setup/photos">
              Photos and verification
            </a>
            {report.next_action === "wait" && (
              <a className="text" href="/me#alerts">
                Optional ready alert
              </a>
            )}
          </div>
        </section>
      )}
      {report?.content && (
        <Editor
          voice={allowed}
          grant={() => setAllowed(true)}
          key={report.report_revision}
          report={report}
          current={current}
          command={command}
          update={(result) => {
            setReport(result);
            requestAnimationFrame(() =>
              document.getElementById("reflection-observation")?.focus(),
            );
          }}
        />
      )}
      <div className="actions">
        <a href="/review">Back to review</a>
        <a href="/home">Return Home</a>
      </div>
      {report && current && (
        <Confirm
          label="Delete report"
          title="Delete this private reflection?"
          detail="This permanently removes the draft and stops any pending work. Your interview and profile stay saved."
          action={() =>
            command(async () => {
              await write(
                "me/report",
                { expected_report_revision: report.report_revision },
                "DELETE",
              );
              setReport(null);
              focusHeading();
            })
          }
        />
      )}
    </div>
  );
}
