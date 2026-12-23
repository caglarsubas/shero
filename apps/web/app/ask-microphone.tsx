"use client";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { limitSeconds, micMime } from "../../../packages/contracts/microphone";
import { Issue, request, type Setup } from "./shared";
import { type InputLevel, listen } from "./microphone";
import { TranscriptReview } from "./ask-voice";

type Stage =
  | "ready"
  | "permission"
  | "listening"
  | "transcribing"
  | "review"
  | "offline"
  | "checking"
  | "discarded";

function lostGrant(err: unknown) {
  return (
    err instanceof Issue &&
    err.status >= 400 &&
    err.status < 500 &&
    err.status !== 408 &&
    err.status !== 429
  );
}
async function verifyAccess(signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(2500);
  return request<Setup>("me/setup", {
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
  }).catch((err: unknown) =>
    lostGrant(err) ? { mic_grant: undefined } : ("unreachable" as const),
  );
}
export function Microphone({
  grant,
  csrf,
  type,
  keyboard,
  examples,
  ask,
}: {
  grant: string;
  csrf: string;
  type: (refused?: boolean) => void;
  keyboard: () => void;
  examples: () => void;
  ask: (words: string) => void;
}) {
  const [stage, setStage] = useState<Stage>("ready");
  const [level, setLevel] = useState<InputLevel>("waiting");
  const [seconds, setSeconds] = useState(limitSeconds);
  const [heard, setHeard] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const session = useRef<AbortController | null>(null);
  const finish = useRef<Awaited<ReturnType<typeof listen>> | null>(null);
  function discard() {
    session.current?.abort();
    session.current = null;
    finish.current = null;
    setHeard("");
  }
  function exit() {
    discard();
    type();
  }
  function typeInstead() {
    discard();
    keyboard();
  }
  function interrupted() {
    discard();
    setStage("discarded");
  }
  useLayoutEffect(() => {
    if (stage === "review") return; // The transcript manages its own focus.
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [stage]);
  useLayoutEffect(() => {
    return () => {
      session.current?.abort();
      session.current = null;
      finish.current = null;
    };
  }, []);
  useEffect(() => {
    if (stage !== "listening") return;
    const timer = setInterval(
      () => setSeconds((n) => Math.max(0, n - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [stage]);
  // Revocations on another device do not trigger a local BroadcastChannel event.
  const permissionLost = useEffectEvent(() => {
    discard();
    // Use the denied state so the composer can restore focus after it mounts.
    type(true);
  });
  const interruptedCheck = useEffectEvent(() => {
    discard();
    setStage("offline");
  });
  // Losing contact is different from an explicit revocation. Discard the
  // result in either case. A retry rechecks access, never the recording.
  const paused = stage === "offline" || stage === "checking";
  useEffect(() => {
    if (paused) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const current = await verifyAccess();
      if (stopped) return;
      if (current === "unreachable") return interruptedCheck();
      if (current.mic_grant !== grant) return permissionLost();
      timer = setTimeout(poll, 1500);
    };
    timer = setTimeout(poll, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [grant, paused]);
  async function checkAgain() {
    if (stage !== "offline" || session.current || document.hidden) return;
    const check = new AbortController();
    session.current = check;
    setStage("checking");
    const current = await verifyAccess(check.signal);
    if (check.signal.aborted || document.hidden) return;
    session.current = null;
    if (current === "unreachable") setStage("offline");
    else if (current.mic_grant !== grant) type(true);
    else setStage("ready");
  }
  async function start() {
    if (stage !== "ready" || session.current || document.hidden) return;
    const control = new AbortController();
    session.current = control;
    setLevel("waiting");
    setStage("permission");
    const timer = setTimeout(() => {
      if (!control.signal.aborted) interrupted();
    }, 30000);
    try {
      const complete = await listen(
        control.signal,
        () => {
          if (!control.signal.aborted) interrupted();
        },
        setLevel,
      );
      if (control.signal.aborted) return;
      if (document.hidden) {
        exit();
        return;
      }
      finish.current = complete;
      setSeconds(limitSeconds);
      setStage("listening");
    } catch {
      if (!control.signal.aborted) {
        discard();
        // Preserve any typed draft. A refused prompt should return to typing.
        type(true);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  async function stop() {
    const control = session.current;
    if (!control || !finish.current) return;
    const complete = finish.current;
    finish.current = null;
    let data: Uint8Array<ArrayBuffer> | undefined;
    try {
      data = complete();
      if (document.hidden) {
        exit();
        return;
      }
      setStage("transcribing");
      const signal = AbortSignal.any([
        control.signal,
        AbortSignal.timeout(23000),
      ]);
      const setup = await verifyAccess(signal);
      if (control.signal.aborted || document.hidden) return;
      if (setup === "unreachable") {
        discard();
        setStage("offline");
        return;
      }
      if (setup.mic_grant !== grant) {
        discard();
        type(true);
        return;
      }
      const response = await request<{ heard: string }>("me/voice/microphone", {
        method: "POST",
        body: data,
        signal,
        headers: {
          "Content-Type": micMime,
          "X-Voice-Grant": grant,
          "X-CSRF-Token": csrf,
          "Idempotency-Key": crypto.randomUUID(),
        },
      });
      if (control.signal.aborted || document.hidden) return;
      setHeard(response.heard);
      setStage("review");
    } catch (err) {
      if (control.signal.aborted) return;
      if (lostGrant(err)) {
        discard();
        type(true);
      } else interrupted();
    } finally {
      data?.fill(0);
    }
  }
  function retry() {
    discard();
    setStage("ready");
  }
  if (stage === "review")
    return (
      <TranscriptReview
        microphone
        heard={heard}
        scripted={false}
        retry={retry}
        cancel={exit}
        type={typeInstead}
        ask={(text) => {
          discard();
          ask(text);
        }}
      />
    );
  const title = {
    ready: "Use your microphone?",
    permission: "Waiting for access",
    listening: "Listening",
    transcribing: "Transcribing",
    offline: "Voice check interrupted",
    checking: "Checking access",
    discarded: "Recording discarded",
  }[stage];
  return (
    <section className="ask-mic" data-mic={stage}>
      <h3 ref={heading} tabIndex={-1}>
        {title}
      </h3>
      {stage === "ready" && (
        <>
          <p>
            Read the line after Listening appears. Tap Stop &amp; review within{" "}
            {limitSeconds} seconds. For commute questions, use typing.
          </p>
          <p>
            Stop &amp; review sends audio over USB to this Mac. It transcribes
            offline and scores the first result before you review it. We keep
            test counts and masked screens. Audio and transcripts are discarded.
          </p>
          <div className="ask-actions">
            <button className="solid" type="button" onClick={start}>
              Use microphone
            </button>
          </div>
        </>
      )}
      {stage === "permission" && (
        <p>
          Allow microphone access on this device or cancel and type instead.
        </p>
      )}
      {stage === "listening" && (
        <>
          <p>
            Microphone on · <span role="timer">{seconds} seconds left</span>
          </p>
          <p role="status">
            {level === "quiet"
              ? "Very quiet. Try moving closer to the microphone."
              : level === "loud"
                ? "Very loud. Move the phone a little farther away."
                : level === "sound"
                  ? "Sound detected. Finish the line before you stop."
                  : "Read the whole line at a steady pace."}
          </p>
          <p>Cancel or let time run out to discard the recording.</p>
        </>
      )}
      {stage === "transcribing" && (
        <p>
          Microphone off. This Mac is turning your speech into text. You haven’t
          asked Shero yet.
        </p>
      )}
      {stage === "offline" && (
        <p role="status">
          The microphone is off. Your recording and transcript were discarded.
          Check access again or type your question.
        </p>
      )}
      {stage === "checking" && (
        <p>Microphone off. Checking your voice permission.</p>
      )}
      {stage === "discarded" && (
        <p>
          The microphone is off. I couldn’t finish this recording. You can try
          again or type.
        </p>
      )}
      <div className="ask-actions">
        <button type="button" onClick={exit}>
          Cancel
        </button>
        {stage === "listening" && (
          <button className="solid" type="button" onClick={stop}>
            Stop &amp; review
          </button>
        )}
        {stage === "discarded" && (
          <button type="button" onClick={retry}>
            Retry
          </button>
        )}
        {stage === "offline" && (
          <button type="button" onClick={checkAgain}>
            Check access again
          </button>
        )}
        {(stage === "ready" ||
          stage === "discarded" ||
          stage === "offline") && (
          <button type="button" onClick={typeInstead}>
            Type instead
          </button>
        )}
      </div>
      {stage === "ready" && (
        <button type="button" className="text" onClick={examples}>
          Try a silent example
        </button>
      )}
    </section>
  );
}
