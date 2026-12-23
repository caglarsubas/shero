"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  SpeakerLoudIcon,
  SpeakerOffIcon,
  KeyboardIcon,
  Pencil2Icon,
  PlayIcon,
} from "@radix-ui/react-icons";
import type { Interview } from "../../../packages/contracts/interview";
import {
  samples,
  edits,
  sampleClip,
  type Sample,
  type EditSample,
} from "../../../packages/contracts/voice";
import { synthesizePrompt } from "../../../packages/providers/synthesis";
import {
  Issue,
  Modal,
  Next,
  request,
  useApp,
  focusHeading,
  type Setup,
} from "./shared";
import "./voice.css";

type Speech = "question" | "answer" | "correction";

type VoiceControl = "type-instead" | "voice-sample" | "interrupt-voice";

// A frame can run before React commits the new question or re-enables its
// controls on WebView. Deliver the requested focus after that commit only,
// and respect a member who has already moved to another control.
export function useVoiceFocus(busy: boolean) {
  const request = useRef<{ id: VoiceControl; previous: Element | null } | null>(
    null,
  );
  useLayoutEffect(() => {
    const target = request.current;
    if (!target || busy) return;
    request.current = null;
    if (
      !document.hidden &&
      (document.activeElement === target.previous ||
        document.activeElement === document.body)
    )
      document.getElementById(target.id)?.focus();
  });
  return (id: VoiceControl) => {
    request.current = { id, previous: document.activeElement };
  };
}

// Each audio element belongs to one local sample. Neither a late end event nor a
// promise settled after a mode switch may complete a newer capture.
export function useClip() {
  const active = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<Speech>();
  const [failed, setFailed] = useState(false);
  const stop = useCallback(() => {
    const audio = active.current;
    if (!audio) return;
    active.current = null;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute("src");
    setPlaying(undefined);
  }, []);
  useEffect(() => {
    function background() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", background);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", background);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [stop]);
  const play = (
    name: Speech,
    src: string,
    ended: () => void,
    fallback?: () => void,
  ) => {
    stop();
    setFailed(false);
    const audio = new Audio(src);
    active.current = audio;
    setPlaying(name);
    const unavailable = () => {
      if (active.current !== audio) return;
      stop();
      if (fallback) fallback();
      else setFailed(true);
    };
    audio.onended = () => {
      if (active.current !== audio) return;
      stop();
      if (!document.hidden) ended();
    };
    audio.onerror = unavailable;
    audio.play().catch(unavailable);
  };
  return { play, stop, playing, failed };
}

function Consent({ close, allow }: { close: () => void; allow: () => void }) {
  return (
    <Modal title="Try simulated voice?" close={close}>
      <p>
        Play generated speech and practice correcting captions. No microphone,
        recording or external service. Only local samples play through your
        speakers.
      </p>
      <p className="small">
        Accepted transcripts follow the same 90-day limit as typed answers.
        Withdraw voice access in Help at any time.
      </p>
      <Next
        onClick={() => {
          close();
          allow();
        }}
      >
        Allow simulated voice
      </Next>
      <button type="button" className="text" onClick={close}>
        Keep typing
      </button>
    </Modal>
  );
}

export function SpokenCorrection({
  voice,
  draft,
  grant,
  apply,
  reflection = false,
  chooseSample = false,
}: {
  voice: boolean;
  draft: string;
  grant: () => void;
  apply: (text: string) => void;
  reflection?: boolean;
  chooseSample?: boolean;
}) {
  const { run, write, busy } = useApp();
  const [selected, setSelected] = useState<EditSample | "">(
    reflection ? "reflection" : chooseSample ? "" : "travel_edit",
  );
  const [asking, setAsking] = useState(false);
  const { play, stop, playing, failed } = useClip();
  // A correction belongs to the exact editor and draft it started in. Typing,
  // canceling or leaving for preview invalidates even an in-flight transcript.
  const editor = useRef<{ draft: string } | null>(null);
  useLayoutEffect(() => {
    editor.current = { draft };
    return () => {
      editor.current = null;
      stop();
    };
  }, [draft, stop]);
  function start() {
    if (!selected) return;
    const original = editor.current;
    const src = sampleClip(selected);
    if (!src || !original || original.draft !== draft || document.hidden)
      return;
    play("correction", src, () => {
      run(async () => {
        const result = await write<{ text: string }>("me/edits/voice", {
          sample: selected,
        });
        if (editor.current === original && !document.hidden) apply(result.text);
      });
    });
  }
  return (
    <div className="voice-edit">
      {!reflection && (
        <label>
          Voice correction
          <select
            value={selected}
            disabled={busy || !!playing}
            onChange={(event) =>
              setSelected(event.target.value as EditSample | "")
            }
          >
            {chooseSample && <option value="">Other voice examples</option>}
            {(Object.keys(edits) as EditSample[])
              .filter((name) => name !== "reflection")
              .map((name) => (
                <option value={name} key={name}>
                  {chooseSample && name === "travel_edit"
                    ? "Travel for dates"
                    : edits[name].label}
                </option>
              ))}
          </select>
        </label>
      )}
      <p className="small">
        {selected
          ? `Simulated speech replaces the draft with “${edits[selected].text}”`
          : "There’s no voice sample for a commute. Type the change below."}
      </p>
      {playing ? (
        <button type="button" onClick={stop}>
          <SpeakerOffIcon aria-hidden />
          Interrupt
        </button>
      ) : selected ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => (voice ? start() : setAsking(true))}
        >
          <SpeakerLoudIcon aria-hidden />
          Play correction
        </button>
      ) : null}
      {failed && (
        <p role="alert">Audio couldn’t play. Type the correction instead.</p>
      )}
      {asking && (
        <Consent
          close={() => setAsking(false)}
          allow={() =>
            run(async () => {
              const original = editor.current;
              await write("me/consents", { voice: true });
              grant();
              if (original === editor.current) start();
            })
          }
        />
      )}
    </div>
  );
}

const examples: Record<string, Sample> = {
  "What you want": "commitment",
  "Your week": "weekend",
  Boundaries: "boundary",
  "Making plans": "plans",
  Travel: "travel",
  "Optional depth": "example",
};
export type VoiceAttempt = {
  turn_count: number;
  capture_id: string;
  expected_interview_revision: number;
  draft: string;
};

type VoiceProps = {
  focusVoiceControl: (id: VoiceControl) => void;
  uncertain: (attempt: VoiceAttempt) => void;
  resolved: (result: Interview) => void;
  data: Interview;
  voice: boolean;
  asking: boolean;
  setAsking: (value: boolean) => void;
  grant: () => void;
  update: (next: Interview) => void;
  type: (draft: string) => void;
  hasDraft: boolean;
  clip: ReturnType<typeof useClip>;
};

export function Voice({
  focusVoiceControl,
  data,
  voice,
  uncertain,
  resolved,
  asking,
  setAsking,
  grant,
  update,
  type,
  hasDraft,
  clip,
}: VoiceProps) {
  const { run, write, busy } = useApp();
  const [sample, setSample] = useState<Sample>(
    examples[data.topic] ?? "commitment",
  );
  const [pending, setPending] = useState(false);
  const { play, stop, playing } = clip;
  const path = `interviews/${data.id}/voice`;
  const capture_id = data.capture_id;
  const question = synthesizePrompt(data.prompt);
  const voiceMode = data.mode === "voice";
  const firstMiss = data.voice_state === "missed" && data.misses === 1;
  const sampleDescription = samples[sample].text
    ? "sample-help sample-text"
    : "sample-help";
  const generation = useRef(0);
  const caption = useRef(data.caption ?? "");

  function start() {
    run(async () => {
      if (!voice) {
        await write("me/consents", { voice: true });
        grant();
      }
      const next = await write<Interview>(path, {
        action: "start",
        expected_interview_revision: data.revision,
      });
      update(next);
      if (next.core_complete) focusHeading();
      else focusVoiceControl("voice-sample");
    });
  }
  function switchMode(
    action: "text" | "mute" | "interrupt",
    draft = caption.current,
    notice?: string,
  ) {
    generation.current++;
    stop();
    run(async () => {
      let next: Interview;
      try {
        next = await write<Interview>(path, {
          action,
          ...(capture_id && { capture_id }),
          expected_interview_revision: data.revision,
        });
        if (!next) throw new Issue("OFFLINE");
      } catch (error) {
        if (
          !capture_id ||
          !(error instanceof Issue) ||
          !(
            error.code === "STALE_CAPTURE" ||
            error.code === "OFFLINE" ||
            error.status >= 500
          )
        )
          throw error;
        uncertain({
          turn_count: data.turn_count,
          capture_id,
          expected_interview_revision: data.revision,
          draft,
        });
        return;
      }
      if (next.mode === "text") {
        update(notice ? { ...next, notice } : next);
        type(draft);
      } else {
        update({ ...next, caption: draft || null });
        if (next.core_complete && !draft) focusHeading();
        else focusVoiceControl("type-instead");
      }
    });
  }

  function playbackFailed() {
    switchMode(
      "text",
      caption.current,
      "Audio couldn’t play. You can type your answer here.",
    );
  }

  function submit() {
    stop();
    if (!capture_id) return;
    run(async () => {
      setPending(true);
      try {
        const next = await write<Interview>(path, {
          action: "final",
          capture_id,
          sample,
          expected_interview_revision: data.revision,
        });
        if (!next) throw new Issue("OFFLINE");
        resolved(next);
      } catch (error) {
        if (
          !(error instanceof Issue) ||
          !(
            error.code === "OFFLINE" ||
            error.status >= 500 ||
            error.code === "STALE_CAPTURE"
          )
        )
          throw error;
        uncertain({
          turn_count: data.turn_count,
          capture_id,
          expected_interview_revision: data.revision,
          draft: samples[sample].text,
        });
      } finally {
        setPending(false);
      }
    });
  }

  async function partial(token: number, manual = false) {
    try {
      const next = await write<Interview>(path, {
        action: "partial",
        capture_id,
        sample,
        expected_interview_revision: data.revision,
      });
      if (generation.current !== token || document.hidden || !navigator.onLine)
        return;
      if (!next) throw new Issue("OFFLINE");
      if (next.mode === "text") {
        generation.current++;
        stop();
        resolved(next);
        return;
      }
      caption.current = next.caption ?? "";
      update(next);
      if (manual) focusVoiceControl("type-instead");
    } catch (error) {
      if (generation.current !== token || document.hidden || !navigator.onLine)
        return;
      generation.current++;
      stop();
      if (!capture_id) {
        if (manual) throw error;
        return;
      }
      uncertain({
        turn_count: data.turn_count,
        capture_id,
        expected_interview_revision: data.revision,
        draft: caption.current,
      });
    }
  }

  function speak() {
    const src = sampleClip(sample);
    if (!src) {
      submit();
      return;
    }
    const token = ++generation.current;
    // Partial captions never commit. Cancellation invalidates this callback
    // even if the simulated recognizer replies after the speech clip ends.
    if (samples[sample].text) void partial(token);
    play(
      "answer",
      src,
      () => {
        if (generation.current !== token) return;
        generation.current++;
        submit();
      },
      playbackFailed,
    );
    focusVoiceControl("interrupt-voice");
  }
  useLayoutEffect(() => {
    function cancel() {
      generation.current++;
    }
    window.addEventListener("shero-voice-withdrawn", cancel);
    return () => {
      cancel();
      window.removeEventListener("shero-voice-withdrawn", cancel);
    };
  }, []);

  if (!voiceMode)
    return (
      <>
        <button
          type="button"
          className="voice-talk"
          disabled={busy || hasDraft}
          onClick={() => (voice ? start() : setAsking(true))}
        >
          <SpeakerLoudIcon aria-hidden />
          Talk
        </button>
        {asking && <Consent close={() => setAsking(false)} allow={start} />}
      </>
    );

  const label =
    playing === "question"
      ? "Speaking"
      : pending
        ? "Thinking"
        : capture_id
          ? "Listening"
          : firstMiss
            ? "Missed answer"
            : data.voice_state === "muted"
              ? "Muted"
              : data.voice_state === "interrupted"
                ? "Interrupted"
                : "Ready";
  return (
    <div className="voice-panel">
      <div className="row">
        <strong
          id="voice-stage"
          className="voice-stage"
          data-listening={!!capture_id && playing !== "question"}
        >
          {label} · Simulated
        </strong>
        <button
          id="type-instead"
          type="button"
          disabled={busy}
          aria-describedby={[
            data.notice && "voice-notice",
            data.caption && "voice-caption",
            "interview-question",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => switchMode("text")}
        >
          <KeyboardIcon aria-hidden /> Type instead
        </button>
      </div>
      {firstMiss && !data.notice && (
        <p>I missed that. Try again or type your answer.</p>
      )}
      {(question || playing) && (
        <button
          id="interrupt-voice"
          type="button"
          className="text"
          disabled={busy}
          onClick={() => {
            if (playing) switchMode("interrupt");
            else if (question)
              play("question", question, () => {}, playbackFailed);
          }}
        >
          {playing ? "Interrupt" : "Play question"}
        </button>
      )}
      {(capture_id || playing) && (
        <button
          type="button"
          disabled={busy}
          className="text"
          onClick={() => switchMode("mute")}
        >
          <SpeakerOffIcon aria-hidden />
          Mute
        </button>
      )}
      {capture_id ? (
        <div>
          <label>
            Voice sample
            <select
              id="voice-sample"
              aria-describedby="voice-stage interview-question"
              disabled={busy || !!playing || !!data.caption}
              value={sample}
              onChange={(event) => setSample(event.target.value as Sample)}
            >
              {(Object.keys(samples) as Sample[]).map((name) => (
                <option key={name} value={name}>
                  {samples[name].label}
                </option>
              ))}
            </select>
          </label>
          {data.caption && (
            <p
              id="voice-caption"
              role="status"
              aria-live={playing === "answer" ? "polite" : "off"}
              className="last"
              data-testid="partial"
            >
              Unsent caption · “{data.caption}”
            </p>
          )}
          {samples[sample].text && (
            <p className="small" id="sample-text">
              {data.caption && "Full sample · "}“{samples[sample].text}”
            </p>
          )}
          <p className="small" id="sample-help">
            {data.caption && !playing ? (
              <>
                “I’m done” sends the full sample. “Type instead” keeps just the
                partial caption.
              </>
            ) : !playing && samples[sample].text ? (
              <>
                Playback submits at the end. Choose “Show partial” to edit
                before sending.
              </>
            ) : (
              <>
                Playback submits at the end. You can interrupt or switch to
                typing.
              </>
            )}
          </p>
          <div className="actions">
            {!playing && !data.caption && (
              <button
                type="button"
                className="solid"
                aria-describedby={sampleDescription}
                disabled={busy}
                onClick={speak}
              >
                <PlayIcon aria-hidden />
                Play answer
              </button>
            )}
            {!playing && !data.caption && samples[sample].text && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => partial(++generation.current, true))}
              >
                Show partial
              </button>
            )}
            {!playing && data.caption && samples[sample].text && (
              <button
                type="button"
                aria-describedby="sample-text"
                disabled={busy}
                onClick={() => switchMode("text", samples[sample].text)}
              >
                <Pencil2Icon aria-hidden />
                Edit full sample
              </button>
            )}
            {(playing === "answer" || data.caption) && (
              <button
                type="button"
                aria-describedby={sampleDescription}
                disabled={busy}
                onClick={() => {
                  generation.current++;
                  submit();
                }}
              >
                I’m done
              </button>
            )}
          </div>
        </div>
      ) : data.caption ? (
        <p id="voice-caption" className="last" role="status" aria-live="off">
          Unsent caption · “{data.caption}”. Choose Type instead to edit or
          discard it.
        </p>
      ) : (
        !playing && (
          <Next onClick={start}>
            {firstMiss ? "Try again" : "Start listening"}
          </Next>
        )
      )}
    </div>
  );
}

// Also check consent during an unsent caption. Another browser can withdraw
// permission without sending this page a same-origin broadcast.
export function useVoiceStatus(
  data: Interview | null,
  blocked: boolean,
  playing: boolean,
  update: (next: Interview) => void,
  restoreTyping: (
    next: Interview,
    partial: string,
    permission: boolean,
  ) => void,
) {
  useEffect(() => {
    if (
      data?.mode !== "voice" ||
      data.core_complete ||
      data.status !== "active" ||
      blocked
    )
      return;
    let active = true;
    async function check() {
      if (!data) return;
      if (document.hidden) return;
      const setup = await request<Setup>("me/setup").catch(() => null);
      if (!active || !setup) return;
      if (!setup.can_interview) {
        location.replace("/setup");
        return;
      }
      const latest = await request<Interview>(`interviews/${data.id}`).catch(
        () => null,
      );
      if (!active || !latest || latest.revision < data.revision) return;
      if (latest.status === "finished") {
        location.replace("/review");
      } else if (
        latest.revision > data.revision ||
        (!setup.voice && latest.mode === "text")
      ) {
        restoreTyping(latest, data.caption ?? "", setup.voice);
      } else if (latest.core_complete && !data.caption && !playing) {
        update(latest);
        focusHeading();
      }
    }
    const timer = setInterval(check, 2000);
    window.addEventListener("shero-voice-withdrawn", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("shero-voice-withdrawn", check);
    };
  }, [data, blocked, playing, update, restoreTyping]);
}
