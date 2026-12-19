"use client";

import { useState, useRef, useEffect } from "react";
import { PauseIcon, CheckCircledIcon } from "@radix-ui/react-icons";
import type { Interview, Profile } from "../../../packages/contracts/interview";
import type { Report } from "../../../packages/contracts/report";
import { Next, focusHeading, useApp } from "./shared";

type Result = Profile & { report: Report | null };
const examples: Record<string, string> = {
  "What you want": "I want a committed relationship.",
  "Your week": "I run on Saturdays. On Sundays I work.",
  Boundaries: "I prefer a non-smoker.",
  "Making plans": "I can meet on weeknights.",
  Travel: "I can travel 20 minutes.",
  "Optional depth": "We talked over coffee.",
};

export function Conversation({
  initial,
  onFinish,
}: {
  initial: Interview | null;
  onFinish: (result: Result) => void;
}) {
  const { run, busy, write } = useApp();
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState("");
  const [report, setReport] = useState(false);
  const turnId = useRef<string | null>(null);

  // A backgrounded page stops the active clock, without saving a draft.
  useEffect(() => {
    if (data?.status !== "active" || busy) return;
    const pause = () => {
      if (document.hidden) {
        run(async () =>
          setData(await write<Interview>(`interviews/${data.id}/pause`, {})),
        );
      }
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [data, busy, write, run]);

  function resume() {
    run(async () => {
      setData(await write<Interview>("interviews", {}));
      focusHeading();
    });
  }
  if (!data)
    return (
      <>
        <h1 data-orb tabIndex={-1}>
          Tell me a little about yourself.
        </h1>
        <p>
          I’m Shero, your AI matchmaker. Type for about eight minutes. You can
          skip, stop or come back.
        </p>
        <Next onClick={resume}>Start typing</Next>
      </>
    );

  const path = `interviews/${data.id}`;
  const revision = data.revision;
  const complete = data.core_complete;
  const paused = data.status === "paused";
  const hasDraft = !!draft.trim();

  function answer(
    input:
      | { text: string }
      | { skip: true }
      | { extend: true }
      | { revisit: string },
  ) {
    run(async () => {
      const id = turnId.current ?? crypto.randomUUID();
      turnId.current = id;
      const next = await write<Interview>(`${path}/turns`, {
        mode: "text",
        client_turn_id: id,
        expected_interview_revision: revision,
        ...input,
      });
      turnId.current = null;
      setData(next);
      setDraft("");
      focusHeading();
    }, "Progress saved");
  }
  function finish() {
    run(async () => {
      if (report) await write("me/consents", { report: true });
      const result = await write<Result>(`${path}/finish`, {
        expected_interview_revision: revision,
        request_private_report: report,
      });
      onFinish(result);
    });
  }

  return (
    <>
      <p className="kicker">
        {data.topic} · {paused ? "Paused" : "Typing"}
      </p>
      <h1 data-orb tabIndex={-1}>
        {paused ? "Take your time." : data.prompt}
      </h1>
      {!data.last_answer && !complete && !paused && (
        <p className="small">
          I’m Shero, your AI matchmaker. Allow about eight minutes. Skip, pause
          or finish whenever you like. No recording.
        </p>
      )}
      {data.last_answer && (
        <p className="last">
          <CheckCircledIcon aria-hidden /> Saved answer · “{data.last_answer}”
        </p>
      )}
      {data.notice && <p className="note">{data.notice}</p>}
      {paused ? (
        <>
          <p>
            Your next question is saved.{" "}
            {hasDraft &&
              "An unsent draft will stay here only while this page is open."}
          </p>
          <Next onClick={resume}>Resume</Next>
        </>
      ) : (
        <>
          {!complete && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (hasDraft) answer({ text: draft });
              }}
            >
              <label>
                Your answer
                <textarea
                  required
                  value={draft}
                  disabled={busy}
                  maxLength={500}
                  rows={3}
                  autoComplete="off"
                  placeholder={
                    examples[data.topic]
                      ? `Try “${examples[data.topic]}”`
                      : "Type your answer"
                  }
                  onChange={(event) => {
                    turnId.current = null;
                    setDraft(event.target.value);
                  }}
                />
              </label>
              <Next type="submit" disabled={!hasDraft}>
                Send answer
              </Next>
              <div className="row">
                <button
                  type="button"
                  className="text"
                  disabled={busy || hasDraft}
                  onClick={() => answer({ skip: true })}
                >
                  Skip
                </button>
                <button
                  type="button"
                  className="text"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      setData(await write<Interview>(`${path}/pause`, {}));
                      focusHeading();
                    })
                  }
                >
                  <PauseIcon aria-hidden /> Pause
                </button>
              </div>
              {hasDraft && (
                <p className="small">
                  Send or clear your draft before skipping, leaving or
                  finishing.
                </p>
              )}
            </form>
          )}
          <section className={complete ? "" : "finish"}>
            <label>
              <input
                type="checkbox"
                checked={report}
                onChange={(e) => setReport(e.target.checked)}
              />
              Prepare a private reflection
            </label>
            <p className="small">
              Optional. Use suitable answers for a separate draft only you can
              read. Your review opens right away either way.
            </p>
            <button
              type="button"
              className={complete ? "primary" : ""}
              disabled={busy || hasDraft}
              onClick={finish}
            >
              {complete ? "Review now" : "Finish"}
            </button>
            {complete && !data.extended && (
              <button
                type="button"
                className="text"
                disabled={busy}
                onClick={() => answer({ extend: true })}
              >
                Go deeper · up to 5 more minutes
              </button>
            )}
          </section>
          {data.skipped.some((topic) => topic !== "Optional depth") && (
            <details>
              <summary>Skipped topics</summary>
              {data.skipped
                .filter((topic) => topic !== "Optional depth")
                .map((topic) => (
                  <button
                    type="button"
                    key={topic}
                    disabled={busy || hasDraft}
                    onClick={() => answer({ revisit: topic })}
                  >
                    Revisit {topic}
                  </button>
                ))}
            </details>
          )}
          <details>
            <summary>What can I type?</summary>
            <p className="small">
              The rehearsal understands short sample statements. Try “I run on
              Saturdays. On Sundays I work. I can travel 20 minutes.” A separate
              “Keep ROUTE-X private” stays out of matching and sharing.
            </p>
            <p className="small">
              Use fictional examples. Leave out identifying details, medical
              history and sensitive traits.
            </p>
          </details>
        </>
      )}
    </>
  );
}
