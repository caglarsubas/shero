"use client";

import { flushSync } from "react-dom";
import { useState, useRef, useEffect, useCallback } from "react";
import {
  PauseIcon,
  CheckCircledIcon,
  Pencil2Icon,
} from "@radix-ui/react-icons";
import type {
  Interview,
  Profile,
  VoiceRecovery,
} from "../../../packages/contracts/interview";
import type { Report } from "../../../packages/contracts/report";
import {
  Confirm,
  Issue,
  keepSubmitVisible,
  Next,
  focusHeading,
  request,
  useApp,
} from "./shared";
import {
  Voice,
  useClip,
  useVoiceStatus,
  useVoiceFocus,
  type VoiceAttempt,
} from "./voice";
import "./interview.css";

type Result = Profile & { report: Report | null };
type Change =
  { text: string } | { skip: true } | { extend: true } | { revisit: string };
type Pending = {
  id: string;
  revision: number;
  topic: string;
  input: Change;
};
const examples: Record<string, string> = {
  "What you want": "I want a committed relationship.",
  "Your week": "I run on Saturdays. On Sundays I work.",
  Boundaries: "I prefer a non-smoker.",
  "Making plans": "I can meet on weeknights.",
  Travel: "I can travel 20 minutes.",
  "Optional depth": "We talked over coffee.",
};

// This is a count up from the server snapshot. It never advances a topic or
// forces a close. Pauses, provider stalls and fixed test clocks do not tick.
function ActiveTime({ data }: { data: Interview }) {
  const { active_seconds, active_clock_running } = data;
  const [seconds, setSeconds] = useState(active_seconds);
  useEffect(() => {
    setSeconds(active_seconds);
    if (!active_clock_running) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      if (!document.hidden)
        setSeconds(
          active_seconds + Math.floor((performance.now() - start) / 1000),
        );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active_seconds, active_clock_running]);
  return (
    <span role="timer" aria-live="off" aria-label="Active time">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} active
    </span>
  );
}

function Progress({
  data,
  blocked,
  revisit,
}: {
  data: Interview;
  blocked: boolean;
  revisit: (topic: string) => void;
}) {
  const answered = data.progress.filter(
    (item) => item.status === "answered",
  ).length;
  const skipped = data.progress.filter(
    (item) => item.status === "skipped",
  ).length;
  return (
    <details className="interview-progress">
      <summary aria-labelledby="topic-count" aria-describedby="topic-open">
        <span id="topic-count">
          {answered} of {data.progress.length} answered
          {skipped > 0 && ` · ${skipped} skipped`}
        </span>
        <span id="topic-open">
          {data.progress.length - answered - skipped} open
        </span>
        <ActiveTime data={data} />
      </summary>
      <ul aria-label="Core topics">
        {data.progress.map(({ topic, status }) => {
          const current = topic === data.topic;
          return (
            <li key={topic} aria-current={current ? "step" : undefined}>
              <span>{topic}</span>
              <span>
                {status === "skipped"
                  ? "Skipped"
                  : current && status === "answered"
                    ? "Clarifying"
                    : current
                      ? data.status === "paused"
                        ? "On hold"
                        : "Now"
                      : status === "answered"
                        ? "Answered"
                        : "Open"}
              </span>
              {status === "skipped" &&
                data.status === "active" &&
                data.topic !== "Optional depth" &&
                data.voice_remaining_seconds > 0 && (
                  <button
                    type="button"
                    aria-label={`Revisit ${topic}`}
                    disabled={blocked}
                    onClick={(e) => {
                      const panel = e.currentTarget.closest("details");
                      if (panel) panel.open = false;
                      revisit(topic);
                    }}
                  >
                    Revisit
                  </button>
                )}
            </li>
          );
        })}
      </ul>
      <p>
        One answer can cover several topics. Pauses don’t count toward active
        time. You can finish with open topics and review what’s missing.
      </p>
    </details>
  );
}

function RetryTurn({
  turn,
  lastAnswer,
  offline,
  retry,
  cancel,
}: {
  turn: Pending;
  lastAnswer: string | null;
  offline: boolean;
  retry: () => void;
  cancel: () => void;
}) {
  const { input } = turn;
  const action =
    "text" in input
      ? "Send answer"
      : "skip" in input
        ? "Retry skip"
        : "revisit" in input
          ? `Retry revisit · ${input.revisit}`
          : "Retry optional depth";
  return (
    <>
      <p className="note" id="retry-help">
        {"text" in input && input.text.trim().normalize("NFC") === lastAnswer
          ? "This text matches your last saved answer."
          : "We lost the reply from Shero."}{" "}
        Choose <strong>{action}</strong> to try the same step again. It only
        counts once.
      </p>
      {"text" in input && (
        <label>
          Your answer
          <textarea
            readOnly
            rows={3}
            autoComplete="off"
            aria-describedby="retry-help"
            value={input.text}
          />
        </label>
      )}
      <Next disabled={offline} onClick={retry}>
        {action}
      </Next>
      <Confirm
        label="Continue without retrying"
        title="Check saved progress instead?"
        detail="This clears the local copy of this request. Anything already saved stays in your interview."
        action={cancel}
      />
    </>
  );
}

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
  const focusVoiceControl = useVoiceFocus(busy);
  const [data, setData] = useState(initial);
  const [otherCapture, setOtherCapture] = useState(false);
  const [rephrase, setRephrase] = useState(false);
  const hint = useRef<HTMLHeadingElement>(null);
  // Keep unsent text in this document only. Revisions also change on pause,
  // resume and voice transitions, so bind a draft to the submitted steps.
  const [local, setLocal] = useState<{
    text: string;
    id: string;
    turns: number;
  }>();
  const draft = local?.text ?? "";
  const setDraft = useCallback(
    (text: string, turns = data?.turn_count) => {
      setRephrase(false);
      setLocal(
        text && data && turns !== undefined
          ? { text, id: data.id, turns }
          : undefined,
      );
    },
    [data],
  );
  const changed =
    !!local && (local.id !== data?.id || local.turns !== data.turn_count);
  const [report, setReport] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [pendingVoice, setPendingVoice] = useState<VoiceAttempt>();
  const [stale, setStale] = useState(false);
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
  // A new document must not inherit an open voice session from a lost page.
  const [interrupted, setInterrupted] = useState(
    initial?.mode === "voice" || document.hidden,
  );
  const [pauseFailed, setPauseFailed] = useState(false);
  const interruptions = useRef(0);
  const [question, setQuestion] = useState<Pick<
    Interview,
    "topic" | "prompt"
  > | null>(null);
  const clip = useClip();
  useEffect(() => {
    function withdraw(event: Event) {
      event.preventDefault();
      clip.stop();
      setAllowed(false);
    }
    window.addEventListener("shero-voice-withdrawn", withdraw);
    return () => window.removeEventListener("shero-voice-withdrawn", withdraw);
  }, [clip.stop]);
  useEffect(() => {
    if (data && !data.core_complete) {
      setQuestion({ topic: data.topic, prompt: data.prompt });
    }
  }, [data]);

  const [focusInput, setFocusInput] = useState(false);
  const type = useCallback(
    (text: string) => {
      setDraft(text);
      setStale(false);
      setFocusInput(true);
    },
    [setDraft],
  );
  const restoreTyping = useCallback(
    (
      next: Interview,
      partial: string,
      permission: boolean,
      turns = data?.turn_count,
    ) => {
      clip.stop();
      setAllowed(permission);
      setData(next);
      // Never adopt a capture opened in another session. Only a deliberate
      // return here may switch that session back to typing.
      if (next.mode === "voice" && next.status === "active") {
        setOtherCapture(true);
        setDraft(partial, turns);
        focusHeading();
      } else if (next.status === "paused" || next.turn_count !== turns) {
        setDraft(partial, turns);
        focusHeading();
      } else type(partial);
    },
    [clip.stop, type, setDraft, data?.turn_count],
  );
  useVoiceStatus(
    data,
    busy || offline || interrupted || !!pendingVoice || otherCapture,
    !!clip.playing || !!draft,
    setData,
    restoreTyping,
  );
  useEffect(() => {
    if (focusInput && !busy && textarea.current) {
      textarea.current.focus();
      setFocusInput(false);
    } else if (rephrase && !busy) hint.current?.focus();
  }, [focusInput, busy, rephrase]);
  useEffect(() => {
    function disconnected() {
      clip.stop();
      setConnection("offline");
      if (!otherCapture && data?.mode === "voice" && data.status === "active") {
        type(data.caption ?? "");
        setData({ ...data, mode: "text", caption: null, capture_id: null });
      }
    }
    const online = () => {
      setPauseFailed(false);
      setConnection("reconnecting");
    };
    window.addEventListener("offline", disconnected);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", disconnected);
      window.removeEventListener("online", online);
    };
  }, [data, clip.stop, type, otherCapture]);

  // A network loss can race the response to a voice start or final. Read the
  // acknowledged turn before invalidating any surviving capture. Do not send
  // or clear the local draft when the connection comes back.
  useEffect(() => {
    if (connection !== "reconnecting" || busy) return;
    if (
      data?.status !== "active" ||
      pendingVoice ||
      interrupted ||
      otherCapture
    ) {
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
  }, [
    connection,
    busy,
    data,
    run,
    write,
    pendingVoice,
    interrupted,
    otherCapture,
  ]);

  // Remove the interview before returning from either lifecycle callback.
  // A slow, rejected or offline pause must never bring the editor back.
  useEffect(() => {
    const hide = () => {
      interruptions.current++;
      clip.stop();
      flushSync(() => {
        setInterrupted(true);
        setAskVoice(false);
      });
    };
    const visibility = () => {
      if (document.hidden) hide();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
    };
  }, [clip.stop]);

  useEffect(() => {
    if (
      !interrupted ||
      otherCapture ||
      pauseFailed ||
      busy ||
      offline ||
      data?.status !== "active"
    )
      return;
    run(async () => {
      if (data.caption) setDraft(data.caption);
      try {
        const next = await write<Interview>(`interviews/${data.id}/pause`, {});
        if (next.status !== "paused") throw new Issue("STALE");
        setData(next);
        focusHeading();
      } catch (error) {
        setPauseFailed(true);
        if (error instanceof Issue && error.code === "STALE") {
          const latest = await request<Interview>(`interviews/${data.id}`);
          if (latest.status === "finished") {
            setData(latest);
            focusHeading();
            return;
          }
        }
        // Give this page its own retry. A generic Reload prompt would
        // throw away the unsent draft that the member is trying to keep.
        if (!(error instanceof Issue && error.code === "OFFLINE")) throw error;
        focusHeading();
      }
    });
  }, [
    data,
    interrupted,
    otherCapture,
    pauseFailed,
    busy,
    offline,
    write,
    run,
    setDraft,
  ]);

  function resume(talk = false) {
    const attempt = interruptions.current;
    run(async () => {
      const current = await write<Interview>("interviews", {});
      // A different page may have resumed and opened a voice capture.
      // Never inherit its controls, even when no answer was submitted.
      const resumed =
        current.status === "active" && current.mode === "voice"
          ? await write<Interview>(`interviews/${current.id}/voice`, {
              action: "text",
              expected_interview_revision: current.revision,
            })
          : current;
      setData(resumed);
      setOtherCapture(false);
      if (attempt !== interruptions.current) return;
      setInterrupted(false);
      setAskVoice(talk);
      if (
        !talk &&
        draft.trim() &&
        !pending &&
        resumed.status === "active" &&
        local?.id === resumed.id &&
        local.turns === resumed.turn_count
      )
        setFocusInput(true);
      else if (!talk) focusHeading();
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
          <a className="text" href="/interview?start=basics">
            Try the short form
          </a>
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

  function voiceResult(next: Interview) {
    if (next.voice_state === "disconnected" && data?.caption) {
      setData(next);
      type(data.caption);
      return;
    }
    // A disconnect can copy an unsent caption into the editor while
    // the final reply is in flight. Never reuse it for a new question.
    setDraft("");
    setData(next);
    if (next.mode === "text" && !next.core_complete && next.status === "active")
      type("");
    else if (next.voice_state === "missed" && !next.core_complete)
      focusVoiceControl("type-instead");
    else focusHeading();
  }

  function checkVoice(attempt: VoiceAttempt) {
    run(async () => {
      const result = await write<VoiceRecovery>(`${path}/voice`, {
        action: "recover",
        capture_id: attempt.capture_id,
        expected_interview_revision: attempt.expected_interview_revision,
      });
      if (!result?.resolution) throw new Issue("OFFLINE");
      setPendingVoice(undefined);
      // After a saved answer the interview stays in voice mode, ready
      // for the next question. Only an open capture belongs to a listener.
      if (
        (result.mode === "voice" &&
          (result.resolution !== "saved" || !!result.capture_id)) ||
        (result.resolution === "changed" &&
          (result.turn_count !== attempt.turn_count ||
            result.status !== "active"))
      ) {
        restoreTyping(
          result,
          result.resolution === "saved" ? "" : attempt.draft,
          allowed,
          attempt.turn_count,
        );
        return;
      }
      // Pause invalidates the capture too. If the recovery endpoint found
      // no receipt and no step advanced, its sample is still safe to edit.
      if (
        result.resolution === "draft" ||
        (result.resolution === "changed" &&
          result.id === data?.id &&
          result.status === "active" &&
          result.mode === "text" &&
          result.turn_count === attempt.turn_count)
      ) {
        setData({
          ...result,
          notice: attempt.draft
            ? "That answer wasn’t saved. Check the draft before sending."
            : "No answer was saved. You can continue by typing.",
        });
        type(attempt.draft);
      } else
        voiceResult({
          ...result,
          notice:
            result.notice ??
            (result.resolution === "saved"
              ? "Your voice answer was saved. You don’t need to repeat it."
              : "Your interview changed. Check the latest saved progress before continuing."),
        });
    });
  }

  function answer(input: Change) {
    clip.stop();
    run(
      async () => {
        setStale(false);
        setRephrase(false);
        // A lost response may hide a committed turn. Retrying must keep the
        // original ID, revision and payload even across a pause or reconnect.
        const turn = pending ?? {
          id: crypto.randomUUID(),
          revision,
          topic: current.topic,
          input,
        };
        try {
          const result = await write<Interview>(`${path}/turns`, {
            mode: "text",
            client_turn_id: turn.id,
            expected_interview_revision: turn.revision,
            ...turn.input,
          });
          if (!result) throw new Issue("OFFLINE");
          setData(result);
        } catch (error) {
          if (
            error instanceof Issue &&
            error.code === "REPHRASE_PRIVATELY" &&
            "text" in turn.input
          ) {
            setPending(undefined);
            setRephrase(true);
            return;
          }
          if (error instanceof Issue && error.code === "STALE") {
            // The server checks turn identity before revision. STALE means
            // this attempt wasn't saved. Keep the draft through the refresh.
            setPending(undefined);
            setStale(true);
            setConnection("reconnecting");
            throw error;
          }
          if (
            error instanceof Issue &&
            (error.code === "OFFLINE" || error.status >= 500)
          )
            setPending(turn);
          else setPending(undefined);
          throw error;
        }
        setPending(undefined);
        setDraft("");
        focusHeading();
      },
      "text" in input ? "" : "Progress saved",
    );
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

  if (data.status === "finished") {
    return (
      <>
        <h1 tabIndex={-1}>This interview has finished</h1>
        <p>Open your saved review to check or correct your answers.</p>
        <a href="/review" className="primary">
          Open review
        </a>
      </>
    );
  }

  if (otherCapture) {
    return (
      <>
        <h1 tabIndex={-1}>Your interview is open elsewhere.</h1>
        <p>
          Resume here to stop the other voice session and continue by typing.
        </p>
        <Next disabled={offline} onClick={() => resume()}>
          Resume here
        </Next>
      </>
    );
  }

  if (interrupted && !paused) {
    return (
      <>
        <h1 tabIndex={-1} className="interview-question" data-orb>
          Interview hidden
        </h1>
        <p role="status" className="note">
          {offline
            ? "Reconnect to pause the interview. The timer may still be running."
            : pauseFailed
              ? "We couldn’t confirm the pause. The timer may still be running."
              : "Waiting for Shero to confirm the pause…"}
        </p>
        <p>
          Keep this page open. Unsent text isn’t saved when this page closes.
        </p>
        {connection === "retry" && (
          <Next onClick={() => setConnection("reconnecting")}>
            Retry connection
          </Next>
        )}
        {pauseFailed && !offline && (
          <Next onClick={() => setPauseFailed(false)}>Retry pause</Next>
        )}
      </>
    );
  }

  if (changed && !paused && !pending && !pendingVoice) {
    return (
      <>
        <h1 tabIndex={-1} className="interview-question" data-orb>
          Your question changed.
        </h1>
        <p id="draft-change">
          Your interview moved on. This earlier draft wasn’t sent from this
          page. Copy any text you want to keep before discarding it.
        </p>
        <label>
          Earlier draft
          <textarea
            readOnly
            value={draft}
            aria-describedby="draft-change"
            rows={3}
            autoComplete="off"
          />
        </label>
        <Next
          onClick={() => {
            setDraft("");
            focusHeading();
          }}
        >
          Discard draft
        </Next>
      </>
    );
  }

  return (
    <>
      {!interrupted && (
        <Progress
          data={data}
          blocked={busy || hasDraft || offline || !!pending || !!pendingVoice}
          revisit={(topic) => answer({ revisit: topic })}
        />
      )}
      <p className="kicker">
        {!interrupted && <>{pending?.topic ?? current.topic} · </>}
        {paused
          ? "Paused"
          : pending
            ? "Check progress"
            : data.mode === "voice"
              ? "Voice rehearsal"
              : "Typing"}
      </p>
      {!paused && !pending && data.prompt_context && (
        <p id="prompt-context" className="prompt-context">
          {data.prompt_context}
        </p>
      )}
      <h1
        id="interview-question"
        className="interview-question"
        data-orb
        tabIndex={-1}
        aria-describedby={
          pendingVoice && !paused
            ? "voice-help"
            : paused
              ? "pause-place"
              : pending
                ? "retry-help"
                : [
                    data.voice_state === "accepted" && "voice-saved",
                    data.prompt_context && "prompt-context",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
        }
      >
        {pendingVoice && !paused
          ? "Let’s check your voice answer."
          : paused
            ? "Take your time."
            : pending
              ? "Let’s check your last step."
              : current.prompt}
      </h1>
      {!data.last_answer &&
        !complete &&
        !paused &&
        !pending &&
        !pendingVoice && (
          <p className="small">
            I’m Shero, your AI matchmaker. Allow about eight minutes. Skip,
            pause or finish whenever you like. No recording.
          </p>
        )}
      {data.voice_state === "accepted" && (
        <span hidden id="voice-saved">
          Voice answer saved.
        </span>
      )}
      {!paused && data.last_answer && (
        <p className="last" role="status">
          <CheckCircledIcon aria-hidden /> Saved answer · “{data.last_answer}”
        </p>
      )}
      {!interrupted && data.notice && !pendingVoice && (
        <p className="note" id="voice-notice">
          {data.notice}
        </p>
      )}
      {connection === "offline" && (
        <p role="status" className="note">
          {pendingVoice
            ? "Reconnect to check your voice answer."
            : paused
              ? "Disconnected. Reconnect to resume."
              : pending
                ? "Disconnected. You can type again after checking your last action. Keep this page open."
                : "Disconnected. You can type here. Keep this page open and send your draft when you reconnect."}
        </p>
      )}
      {stale && !offline && (
        <p role="status" className="note">
          Your interview changed. This request didn’t save. Check your place
          before trying again.
        </p>
      )}
      {connection === "reconnecting" && <p role="status">Reconnecting…</p>}
      {connection === "retry" && (
        <button type="button" onClick={() => setConnection("reconnecting")}>
          Retry connection
        </button>
      )}
      {pendingVoice && !paused ? (
        <>
          <p className="note" id="voice-help">
            We couldn’t confirm whether that answer was saved. Check your
            progress without sending it again. If the simulated capture is still
            open, we’ll stop it and return to typing.
          </p>
          <Next disabled={offline} onClick={() => checkVoice(pendingVoice)}>
            Check saved voice answer
          </Next>
        </>
      ) : paused ? (
        <>
          <div id="pause-place">
            {pending || pendingVoice ? (
              <p>Resume to check whether your last action saved.</p>
            ) : (
              <>
                <p className="last">
                  <CheckCircledIcon aria-hidden /> Your place is saved.
                  {!interrupted && (
                    <strong className="pause-question">{current.prompt}</strong>
                  )}
                </p>
                {hasDraft ? (
                  <div className="note">
                    <p className="kicker">
                      <Pencil2Icon aria-hidden /> Draft on this page
                    </p>
                    <p>
                      Resume to check your draft. Leaving or reloading this page
                      clears the unsent text.
                    </p>
                  </div>
                ) : (
                  <p className="small">
                    Unsent text isn’t saved when this page closes.
                  </p>
                )}
              </>
            )}
          </div>
          <Next disabled={offline} onClick={() => resume()}>
            Resume
          </Next>
        </>
      ) : pending ? (
        <RetryTurn
          turn={pending}
          lastAnswer={data.last_answer}
          offline={offline}
          retry={() => answer(pending.input)}
          cancel={() => {
            setPending(undefined);
            setDraft("");
            setConnection("reconnecting");
            focusHeading();
          }}
        />
      ) : (
        <>
          {!complete && (
            <>
              <Voice
                focusVoiceControl={focusVoiceControl}
                key={`${data.revision}-${data.mode}`}
                data={data}
                voice={allowed}
                asking={askVoice}
                setAsking={setAskVoice}
                grant={() => setAllowed(true)}
                update={setData}
                uncertain={(attempt) => {
                  setDraft("");
                  setPendingVoice(attempt);
                  focusHeading();
                }}
                resolved={voiceResult}
                type={type}
                hasDraft={hasDraft || offline}
                clip={clip}
              />
              {rephrase && data.mode === "text" && (
                <div className="answer-hint">
                  <h2
                    ref={hint}
                    tabIndex={-1}
                    aria-describedby="sample-guidance"
                  >
                    Try another answer
                  </h2>
                  <p id="sample-guidance">
                    This rehearsal only understands short sample phrases. Your
                    answer wasn’t saved. Leave out sensitive details, or discard
                    the draft to skip.
                  </p>
                  {examples[current.topic] && (
                    <>
                      <p id="answer-example">“{examples[current.topic]}”</p>
                      <button
                        type="button"
                        disabled={busy}
                        aria-describedby="answer-example"
                        onClick={() => type(examples[current.topic])}
                      >
                        Use example
                      </button>
                    </>
                  )}
                </div>
              )}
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
                    <span className="row">
                      Your answer
                      {hasDraft && (
                        <span aria-hidden id="draft-status">
                          <Pencil2Icon aria-hidden /> Unsent draft
                        </span>
                      )}
                    </span>
                    <textarea
                      required
                      ref={textarea}
                      aria-describedby={
                        [
                          data.notice && "voice-notice",
                          data.prompt_context && "prompt-context",
                          "interview-question",
                          hasDraft && "draft-status",
                          hasDraft && "draft-help",
                        ]
                          .filter(Boolean)
                          .join(" ") || undefined
                      }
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
                        setStale(false);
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
                      aria-describedby="draft-help"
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
                <p className="small" id="draft-help">
                  Draft on this page. Leaving or reloading clears unsent text.
                  Send or discard it before skipping or finishing.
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
