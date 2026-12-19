"use client";

import { SpokenCorrection } from "./voice";

import { useEffect, useState } from "react";
import { LockClosedIcon } from "@radix-ui/react-icons";
import type { Report, ReportPreview } from "../../../packages/contracts/report";
import { useApp, request, Next, Confirm, focusHeading } from "./shared";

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

function useReport(initial: Report | null) {
  const [report, setReport] = useState(initial);
  const [offline, setOffline] = useState(false);
  const { busy } = useApp();
  useEffect(() => {
    if (busy) return;
    // One outstanding request at a time. Stage and deadline only come from PostgreSQL.
    let stopped = false;
    let timer: number;
    let polling = false;
    const check = async () => {
      if (document.hidden || polling) return;
      polling = true;
      clearTimeout(timer);
      try {
        const current = await request<Report | null>("me/report");
        if (!stopped) {
          setReport(current);
          setOffline(false);
        }
      } catch {
        if (!stopped) setOffline(true);
      } finally {
        polling = false;
        if (!stopped)
          timer = window.setTimeout(
            check,
            report?.next_action === "wait" ? 1000 : 10000,
          );
      }
    };
    timer = window.setTimeout(
      check,
      report?.next_action === "wait" ? 1000 : 10000,
    );
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [busy, report?.next_action]);
  return { report, setReport, offline };
}

function Progress({
  report,
  offline,
}: {
  report: Report | null;
  offline: boolean;
}) {
  return (
    <div role="status">
      {offline ? (
        <p>Can’t check your report. Reconnecting…</p>
      ) : report ? (
        <div data-testid="report-state" data-state={report.state}>
          {report.source_changed && (
            <p>An answer changed. We’ve hidden the previous draft.</p>
          )}
          <p>
            {report.next_action === "budget_hold"
              ? "The rehearsal spending limit has paused private reflections. Your saved review is still available."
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
  const { report, offline } = useReport(initial);
  return (
    <section className="note">
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Private reflection
      </div>
      <Progress report={report} offline={offline} />
      {report?.next_action === "wait" && (
        <p className="small">
          Shero is preparing this separately. You can review or change your
          answers now.
        </p>
      )}
      {report && (
        <div className="row report-actions">
          {report.next_action === "wait" && (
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

function Editor({
  report,
  update,
  voice,
  grant,
}: {
  report: Report;
  update: (result: Report | null) => void;
  voice: boolean;
  grant: () => void;
}) {
  const { run, write } = useApp();
  const [text, setText] = useState<string>();
  const [preview, setPreview] = useState<ReportPreview>();
  const expected_report_revision = report.report_revision;
  const content = report.content;
  if (!content) return null;
  const cancel = () => {
    setText(undefined);
    setPreview(undefined);
  };
  return (
    <>
      <p className="small">
        Private draft. This can include details you haven’t confirmed. It never
        changes matching or your portrait.
      </p>
      {content.quote && (
        <section>
          <div className="kicker">Your words · Exact quote</div>
          <blockquote>“{content.quote}”</blockquote>
        </section>
      )}
      <section>
        <h2>{content.edited ? "Your edit" : "What I heard"}</h2>
        {text === undefined ? (
          <>
            <p>{content.observation}</p>
            <button type="button" onClick={() => setText(content.observation)}>
              Edit reflection
            </button>
          </>
        ) : (
          <>
            {preview ? (
              <>
                <p>
                  <strong>Before</strong> · {preview.before}
                </p>
                <p>
                  <strong>After</strong> · {preview.after}
                </p>
                <Next
                  onClick={() =>
                    run(async () => {
                      update(
                        await write<Report>(
                          `me/report/edits/${preview.edit_id}/confirm`,
                          { expected_report_revision },
                        ),
                      );
                      cancel();
                    }, "Private reflection updated")
                  }
                >
                  Confirm reflection edit
                </Next>
                <button
                  type="button"
                  className="text"
                  onClick={() => setPreview(undefined)}
                >
                  Revise
                </button>
              </>
            ) : (
              <>
                <SpokenCorrection
                  reflection
                  voice={voice}
                  draft={text}
                  grant={grant}
                  apply={setText}
                />
                <label>
                  Private observation
                  <textarea
                    rows={5}
                    value={text}
                    maxLength={500}
                    aria-describedby="observation-guide"
                    onChange={(e) => setText(e.target.value)}
                  />
                </label>
                <p id="observation-guide" className="small">
                  Use simple fictional phrases about plans, timing or weekends.
                  Try “I like a quiet start to the weekend.”
                </p>
                <Next
                  disabled={!text.trim() || text === content.observation}
                  onClick={() =>
                    run(async () =>
                      setPreview(
                        await write<ReportPreview>("me/report/edits/preview", {
                          expected_report_revision,
                          text,
                        }),
                      ),
                    )
                  }
                >
                  Preview edit
                </Next>
              </>
            )}
            <button type="button" className="text" onClick={cancel}>
              Cancel
            </button>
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
  const { report, setReport, offline } = useReport(initial);
  const { run, write } = useApp();
  return (
    <>
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Only you
      </div>
      <h1 tabIndex={-1}>My report</h1>
      <Progress report={report} offline={offline} />
      {report?.next_action === "wait" && (
        <a className="text" href="/me#alerts">
          Optional ready alert
        </a>
      )}
      {report && !offline && (
        <>
          {report.next_action === "retry" && (
            <Next
              onClick={() =>
                run(async () => {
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
          <Editor
            voice={allowed}
            grant={() => setAllowed(true)}
            key={report.report_revision}
            report={report}
            update={setReport}
          />
          <Confirm
            label="Delete report"
            title="Delete this private reflection?"
            detail="This permanently removes the draft and stops any pending work. Your interview and profile stay saved."
            action={() =>
              run(async () => {
                await write(
                  "me/report",
                  { expected_report_revision: report.report_revision },
                  "DELETE",
                );
                setReport(null);
                focusHeading();
              }, "Private reflection deleted")
            }
          />
        </>
      )}
      <div className="actions">
        <a href="/review">Back to review</a>
        <a href="/home">Return Home</a>
      </div>
    </>
  );
}
