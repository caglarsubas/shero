"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { PauseIcon, CheckCircledIcon } from "@radix-ui/react-icons";
import type { Interview, Profile } from "../../../packages/contracts/interview";
import type { Report } from "../../../packages/contracts/report";
import {
  keepSubmitVisible,
  Next,
  focusHeading,
  request,
  useApp,
} from "./shared";
import { Voice, useClip, useVoiceStatus } from "./voice";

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
  voice,
  onFinish,
}: {
  initial: Interview | null;
  voice: boolean;
  onFinish: (result: Result, voice: boolean) => void;
}) {
  const { run, busy, write } = useApp();
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState("");
  const [report, setReport] = useState(false);
  const turnId = useRef<string | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [allowed, setAllowed] = useState(voice);
  // An entry choice may open the explanation. Only the dialog's explicit
  // approval can grant voice access or start a simulated capture.
  const [askVoice, setAskVoice] = useState(() => location.hash === "#talk");
  useEffect(() => {
    if (location.hash === "#talk")
      history.replaceState(history.state, "", location.pathname);
  }, []);
  const [connection, setConnection] = useState<
    "online" | "offline" | "reconnecting" | "retry"
  >("online");
  const offline = connection !== "online";
  const pendingPause = useRef(false);
  const [question, setQuestion] = useState<Pick<
    Interview,
    "topic" | "prompt"
  > | null>(null);
  const clip = useClip();
  useEffect(() => {
    if (data && !data.core_complete) {
      setQuestion({ topic: data.topic, prompt: data.prompt });
    }
  }, [data]);

  const [focusInput, setFocusInput] = useState(false);
  const type = useCallback((text: string) => {
    setDraft(text);
    turnId.current = null;
    setFocusInput(true);
  }, []);
  const restoreTyping = useCallback(
    (next: Interview, partial: string) => {
      clip.stop();
      setAllowed(false);
      setData(next);
      type(partial);
    },
    [clip.stop, type],
  );
  useVoiceStatus(
    data,
    busy || offline,
    !!clip.playing || !!draft,
    setData,
    restoreTyping,
  );
  useEffect(() => {
    if (focusInput && !busy && textarea.current) {
      textarea.current.focus();
      setFocusInput(false);
    }
  }, [focusInput, busy]);
  useEffect(() => {
    function disconnected() {
      clip.stop();
      setConnection("offline");
      if (data?.mode === "voice" && data.status === "active") {
        type(data.caption ?? "");
        setData({ ...data, mode: "text", caption: null, capture_id: null });
      }
    }
    const online = () => setConnection("reconnecting");
    window.addEventListener("offline", disconnected);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", disconnected);
      window.removeEventListener("online", online);
    };
  }, [data, clip.stop, type]);

  // A network loss can race the response to a voice start or final. Read the
  // acknowledged turn before invalidating any surviving capture. Do not send
  // or clear the local draft when the connection comes back.
  useEffect(() => {
    if (connection !== "reconnecting" || busy) return;
    if (data?.status !== "active") {
      setConnection("online");
      return;
    }
    run(async () => {
      const path = `interviews/${data.id}`;
      try {
        const current = await request<Interview>(path);
        const next =
          current.mode === "voice" && current.status === "active"
            ? await write<Interview>(`${path}/voice`, {
                action: "text",
                expected_interview_revision: current.revision,
              })
            : current;
        setData(next);
        setConnection(navigator.onLine ? "online" : "offline");
      } catch (error) {
        setConnection(navigator.onLine ? "retry" : "offline");
        throw error;
      }
    });
  }, [connection, busy, data, run, write]);

  // A backgrounded page stops the active clock, without saving a draft.
  useEffect(() => {
    if (data?.status !== "active") {
      pendingPause.current = false;
      return;
    }
    const flush = () => {
      if (busy || offline || !pendingPause.current) return;
      run(async () => {
        pendingPause.current = false;
        if (data.caption) setDraft(data.caption);
        setData(await write<Interview>(`interviews/${data.id}/pause`, {}));
      });
    };
    const pause = () => {
      if (!document.hidden) return;
      pendingPause.current = true;
      flush();
    };
    flush();
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [data, busy, offline, write, run]);

  function resume(talk = false) {
    run(async () => {
      setData(await write<Interview>("interviews", {}));
      setAskVoice(talk);
      if (!talk) focusHeading();
    });
  }
  if (!data)
    return (
      <>
        <h1 data-orb tabIndex={-1}>
          Tell me a little about yourself.
        </h1>
        <p>
          I’m Shero, your AI matchmaker. Type or play voice clips for about
          eight minutes. You can switch, skip or stop.
        </p>
        <Next onClick={() => resume()}>Start typing</Next>
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => resume(true)}>
            Talk
          </button>
          <a className="text" href="/home">
            Come back later
          </a>
        </div>
      </>
    );

  const path = `interviews/${data.id}`;
  const revision = data.revision;
  const paused = data.status === "paused";
  const hasDraft = !!draft.trim() || !!data.caption;
  const complete = data.core_complete && !hasDraft;
  const current = data.core_complete && hasDraft && question ? question : data;

  function answer(
    input:
      | { text: string }
      | { skip: true }
      | { extend: true }
      | { revisit: string },
  ) {
    clip.stop();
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
    clip.stop();
    run(async () => {
      if (report) await write("me/consents", { report: true });
      const result = await write<Result>(`${path}/finish`, {
        expected_interview_revision: revision,
        request_private_report: report,
      });
      onFinish(result, allowed);
    });
  }

  return (
    <>
      <p className="kicker">
        {current.topic} ·{" "}
        {paused
          ? "Paused"
          : data.mode === "voice"
            ? "Voice rehearsal"
            : "Typing"}
      </p>
      <h1 data-orb tabIndex={-1}>
        {paused ? "Take your time." : current.prompt}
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
      {data.notice && (
        <p className="note" role="status">
          {data.notice}
        </p>
      )}
      {connection === "offline" && (
        <p role="status" className="note">
          Disconnected. You can type here. Keep this page open and send your
          draft when you reconnect.
        </p>
      )}
      {connection === "reconnecting" && <p role="status">Reconnecting…</p>}
      {connection === "retry" && (
        <button type="button" onClick={() => setConnection("reconnecting")}>
          Retry connection
        </button>
      )}
      {paused ? (
        <>
          <p>
            Your next question is saved.{" "}
            {hasDraft &&
              "An unsent draft will stay here only while this page is open."}
          </p>
          <Next onClick={() => resume()}>Resume</Next>
        </>
      ) : (
        <>
          {!complete && (
            <>
              <Voice
                key={`${data.revision}-${data.mode}`}
                data={data}
                voice={allowed}
                asking={askVoice}
                setAsking={setAskVoice}
                grant={() => setAllowed(true)}
                update={setData}
                type={type}
                hasDraft={hasDraft || offline}
                clip={clip}
              />
              {data.mode === "text" && (
                <form
                  ref={keepSubmitVisible}
                  className="answer-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (hasDraft) answer({ text: draft });
                  }}
                >
                  <label>
                    Your answer
                    <textarea
                      required
                      ref={textarea}
                      value={draft}
                      disabled={busy}
                      maxLength={500}
                      rows={3}
                      autoComplete="off"
                      placeholder={
                        examples[current.topic]
                          ? `Try “${examples[current.topic]}”`
                          : "Type your answer"
                      }
                      onChange={(event) => {
                        turnId.current = null;
                        setDraft(event.target.value);
                      }}
                    />
                  </label>
                  <Next type="submit" disabled={!hasDraft || offline}>
                    Send answer
                  </Next>
                  {hasDraft && (
                    <button
                      className="text"
                      type="button"
                      onClick={() => type("")}
                    >
                      Discard draft
                    </button>
                  )}
                </form>
              )}
              <div className="row">
                <button
                  type="button"
                  className="text"
                  disabled={busy || hasDraft || offline}
                  onClick={() => answer({ skip: true })}
                >
                  Skip
                </button>
                <button
                  type="button"
                  className="text"
                  disabled={busy || offline}
                  onClick={() =>
                    run(async () => {
                      clip.stop();
                      if (data.caption) setDraft(data.caption);
                      setData(await write<Interview>(`${path}/pause`, {}));
                      focusHeading();
                    })
                  }
                >
                  <PauseIcon aria-hidden /> Pause
                </button>
              </div>
              {hasDraft && data.mode === "text" && (
                <p className="small">
                  Send or clear your draft before skipping, leaving or
                  finishing.
                </p>
              )}
            </>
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
              disabled={busy || hasDraft || offline}
              onClick={finish}
            >
              {complete ? "Review now" : "Finish"}
            </button>
            {complete && !data.extended && (
              <button
                type="button"
                className="text"
                disabled={busy || offline}
                onClick={() => answer({ extend: true })}
              >
                Go deeper · up to 5 more minutes
              </button>
            )}
          </section>
          {data.voice_remaining_seconds > 0 &&
            data.skipped.some((topic) => topic !== "Optional depth") && (
              <details>
                <summary>Skipped topics</summary>
                {data.skipped
                  .filter((topic) => topic !== "Optional depth")
                  .map((topic) => (
                    <button
                      type="button"
                      key={topic}
                      disabled={busy || hasDraft || offline}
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
