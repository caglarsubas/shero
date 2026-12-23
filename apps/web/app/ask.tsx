"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUpIcon,
  Cross2Icon,
  LockClosedIcon,
  ArrowRightIcon,
} from "@radix-ui/react-icons";
import type { AskOption, Journey } from "../../../packages/contracts/ask";
import { resolveIntent } from "../../../packages/providers/ask";
import { request, type Setup } from "./shared";
import { focusDraft } from "./chat-draft";
import { focusSafety } from "./controls";
import { useAsk } from "./use-ask";
import { AskChoices } from "./ask-choices";
import { flushSync } from "react-dom";
import { Microphone } from "./ask-microphone";
import { questions, TranscriptReview } from "./ask-voice";
import "./ask.css";

export function AskTrigger({ open }: { open: (kind: "ask" | "orb") => void }) {
  return (
    <div className="ask-launch">
      <button
        type="button"
        aria-label="Talk to Shero"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          open("orb");
        }}
      >
        <span className="ask-orb" />
      </button>
      <button
        type="button"
        data-ask-open=""
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          open("ask");
        }}
      >
        Ask Shero
      </button>
    </div>
  );
}

const direct: Record<Journey, string> = {
  J01: "Invitation and waitlist",
  J02: "Continue setup",
  J03: "Return to interview",
  J04: "Review my choices",
  J05: "Check my search",
  J06: "View introduction",
  J07: "Open conversation",
  J08: "Plan together",
  J09: "Check my plan",
  J10: "Review my preferences",
  J11: "Review pause options",
  J12: "View communities",
  J13: "Block or report",
  J14: "Privacy controls",
  J15: "Help",
};
type Props = {
  setup?: Setup;
  csrf: string;
  close: () => void;
  focusInput: boolean;
  children: ReactNode;
};
type Voice =
  | "idle"
  | "microphone"
  | "checking"
  | "sample"
  | "listening"
  | "final"
  | "review"
  | "denied";
const sample = questions[0].text;
export function AskShero({ setup, csrf, close, focusInput, children }: Props) {
  const ask = useAsk(csrf, !!setup);
  const { phase, reply, resolve } = ask;
  const busy = phase === "saving";
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<Voice>("idle");
  const [question, setQuestion] = useState(questions[0]);
  const [micGrant, setMicGrant] = useState("");
  const [clip, setClip] = useState("");
  const [offline, setOffline] = useState(false);
  const [heard, setHeard] = useState("");
  const decoding = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const heading = useId();
  const field = useRef<HTMLInputElement>(null);
  const selector = useRef<HTMLSelectElement>(null);
  const focusOrigin = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (voice !== "sample" && voice !== "denied") return;
    const origin = focusOrigin.current;
    focusOrigin.current = null;
    // Retry unmounts its button while permission is checked. A different
    // focused control means the member continued elsewhere in the dialog.
    if (
      origin &&
      (document.activeElement === origin ||
        document.activeElement === document.body)
    ) {
      if (voice === "denied") field.current?.focus();
      else selector.current?.focus();
    }
  }, [voice]);
  const examples = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const view = reply?.view;
  useLayoutEffect(() => {
    const modal = panel.current;
    if (!modal) return;
    const origin = document.activeElement;
    const top = window.scrollY;
    const viewport = window.visualViewport;
    function position() {
      if (!modal || !viewport || viewport.scale !== 1) return;
      modal.style.setProperty("--ask-top", `${viewport.offsetTop}px`);
      modal.style.setProperty("--ask-height", `${viewport.height}px`);
    }
    modal.showModal();
    function revealInput() {
      if (
        modal?.hasAttribute("data-reflow") &&
        document.activeElement === field.current
      )
        modal.scrollTop = modal.scrollHeight;
    }
    function reflow() {
      if (!modal) return;
      const unit = Number.parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      modal.toggleAttribute(
        "data-reflow",
        modal.clientHeight < unit * 24 || modal.clientWidth < unit * 14,
      );
      // Opening a keyboard can move the composer into normal flow.
      // Keep the active field visible without moving a result being read.
      revealInput();
    }
    const sizing = new ResizeObserver(reflow);
    sizing.observe(modal);
    if (field.current) sizing.observe(field.current);
    reflow();
    modal.addEventListener("focusin", revealInput);
    if (focusInput) field.current?.focus({ preventScroll: true });
    position();
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
      generation.current++;
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
      sizing.disconnect();
      modal.removeEventListener("focusin", revealInput);
      modal.close();
      if (origin instanceof HTMLElement && origin.isConnected)
        origin.focus({ preventScroll: true });
      window.scrollTo(0, top);
    };
  }, [focusInput]);
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    // No request, target or decision belongs in navigation history.
    const key = crypto.randomUUID();
    const href = location.href;
    history.pushState({ ...history.state, ask: key }, "", href);
    let left = false;
    const exit = () => {
      left = true;
      dismiss.current();
    };
    window.addEventListener("popstate", exit);
    window.addEventListener("hashchange", exit);
    return () => {
      window.removeEventListener("popstate", exit);
      window.removeEventListener("hashchange", exit);
      if (!left && location.href === href && history.state?.ask === key)
        history.back();
    };
  }, []);
  const id = view?.request_id;
  useLayoutEffect(() => {
    if (!id && phase !== "lost") return;
    result.current?.focus({ preventScroll: true });
    const reveal = () => {
      page.current?.scrollTo({ top: 0, behavior: "instant" });
      panel.current?.scrollTo({ top: 0, behavior: "instant" });
    };
    reveal();
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [id, phase]);
  useEffect(() => {
    function endVoice() {
      decoding.current?.abort();
      setHeard("");
      generation.current++;
      setVoice((old) => (old === "idle" ? old : "denied"));
    }
    function hide() {
      if (document.hidden) endVoice();
    }
    window.addEventListener("shero-voice-withdrawn", endVoice);
    window.addEventListener("pagehide", endVoice);
    document.addEventListener("visibilitychange", hide);
    return () => {
      generation.current++;
      window.removeEventListener("pagehide", endVoice);
      decoding.current?.abort();
      window.removeEventListener("shero-voice-withdrawn", endVoice);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function voiceStart() {
    focusOrigin.current = document.activeElement;
    decoding.current?.abort();
    setHeard("");
    setClip("");
    ask.cancel();
    const token = ++generation.current;
    setVoice("checking");
    const allowed =
      setup &&
      (await request<Setup>("me/setup", {
        signal: AbortSignal.timeout(5000),
      }).then(
        (s) => (s.voice && s.can_interview && !s.safety_hold ? s : null),
        () => null,
      ));
    if (token === generation.current) {
      setOffline(!!allowed?.offline_clips);
      setMicGrant(allowed?.mic_grant ?? "");
      setVoice(
        allowed?.mic_grant ? "microphone" : allowed ? "sample" : "denied",
      );
    }
  }
  function recover(refused = false) {
    decoding.current?.abort();
    setHeard("");
    generation.current++;
    setVoice(refused ? "denied" : "idle");
    requestAnimationFrame(() => {
      if (
        document.activeElement === document.body ||
        document.activeElement === panel.current
      )
        field.current?.focus();
    });
  }
  async function recognize() {
    const token = ++generation.current;
    const decoder = new AbortController();
    decoding.current = decoder;
    focusOrigin.current = document.activeElement;
    setVoice("listening");
    try {
      const [voice, number] = clip.split("/");
      const data = await request<{ heard: string }>("me/voice/fixture", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrf,
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ voice, clip: number }),
        signal: decoder.signal,
      });
      if (token !== generation.current || document.hidden) return;
      setHeard(data.heard);
      setVoice("review");
    } catch {
      if (token === generation.current) setVoice("denied");
    }
  }
  function showTranscript() {
    if (clip && offline) {
      void recognize();
      return;
    }
    const token = ++generation.current;
    setVoice("listening");
    setTimeout(() => {
      if (token !== generation.current || document.hidden) return;
      if (question.uncertain) {
        setVoice("review");
        return;
      }
      setText(question.text);
      setVoice("final");
    }, 650);
  }
  function submit(value: string, option?: AskOption) {
    if (!value.trim() || busy) return;
    const input_mode =
      voice === "microphone" ||
      voice === "review" ||
      (voice === "final" && value === sample)
        ? "voice"
        : "text";
    const goal = resolveIntent(value);
    const context =
      option ?? (goal.journey === "J04" && !goal.subject ? view : undefined);
    generation.current++;
    setVoice("idle");
    if (voice !== "microphone") setText("");
    setHeard("");
    field.current?.blur();
    void resolve({
      input_mode,
      text: value.trim(),
      ...(context?.context_ref && {
        context_ref: context.context_ref,
        expected_revision: context.expected_revision,
      }),
    });
  }
  function cancel() {
    ask.cancel();
    setText("");
    recover();
  }
  const unmatched = view?.router === "fallback" && view.journey === null;
  function showExamples() {
    ask.cancel();
    requestAnimationFrame(() => examples.current?.focus());
  }
  const pause = view?.journey === "J11" && view.direct === "/home";
  const plan = view?.journey === "J08" && view.direct === "/connection";
  function safetyLink(
    target: "report-start" | "block-accounts",
    label: string,
  ) {
    return (
      <a
        href={`/help/safety#${target}`}
        onClick={(e) => {
          if (location.pathname !== "/help/safety") return;
          e.preventDefault();
          close();
          requestAnimationFrame(() => focusSafety(`#${target}`));
        }}
      >
        {label}
      </a>
    );
  }
  const report = safetyLink("report-start", "Report a concern");
  const permittedLink =
    view?.direct && /^\/(?!\/)[a-z0-9/#-]+$/i.test(view.direct)
      ? pause
        ? "/home#pause-choices"
        : plan
          ? "/connection#plan-heading"
          : view.direct
      : undefined;
  return (
    <dialog
      className="ask-panel"
      data-decision={view?.decision ? "" : undefined}
      aria-labelledby={heading}
      ref={panel}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="ask-top">
        <span className="ask-orb" aria-hidden />
        <h2 id={heading}>Ask Shero</h2>
        <button
          type="button"
          onClick={close}
          className="icon"
          aria-label="Close"
        >
          <Cross2Icon aria-hidden />
        </button>
      </div>
      <div className="ask-page" ref={page}>
        <div className="ask-context">
          <span>{setup ? "Only you" : "Public guidance"}</span>
          <span>
            {view?.router === "engine"
              ? "Local LLM · rehearsal"
              : view?.router === "fallback"
                ? "Local rules · rehearsal"
                : "Local rehearsal"}
          </span>
        </div>
        {voice === "microphone" && (
          <Microphone
            grant={micGrant}
            csrf={csrf}
            type={recover}
            keyboard={() => {
              // Stay within the tap that requested the software keyboard. A
              // transcript never replaces an existing typed draft.
              flushSync(() => recover());
              field.current?.focus();
            }}
            ask={submit}
            examples={() => {
              focusOrigin.current = document.activeElement;
              setVoice("sample");
            }}
          />
        )}
        {voice === "review" && (
          <TranscriptReview
            heard={heard || question.text}
            scripted={!heard}
            retry={voiceStart}
            type={recover}
            cancel={cancel}
            ask={submit}
          />
        )}
        {phase === "idle" && voice !== "microphone" && voice !== "review" && (
          <>
            <h3>
              What would you
              <br />
              <em>like to know?</em>
            </h3>
            <p>
              {setup
                ? "I can check a detail or prepare a choice. You decide what to save."
                : "Ask about joining, the pilot or getting help."}
            </p>
            <div className="ask-starters">
              {(setup?.can_interview
                ? [sample, "When will I hear back?"]
                : ["Can I join in DC?", "Will this cost me anything?"]
              ).map((q, index) => (
                <button
                  key={q}
                  ref={index === 0 ? examples : undefined}
                  type="button"
                  onClick={() => submit(q)}
                >
                  {q}
                  <ArrowRightIcon aria-hidden />
                </button>
              ))}
            </div>
            <div className="ask-links">{children}</div>
          </>
        )}
        {(phase === "reading" || busy) && (
          <p role="status">
            {busy ? "Checking what was saved…" : "Checking your request…"}
          </p>
        )}
        {phase === "lost" && (
          <>
            <h3 ref={result} tabIndex={-1}>
              I can’t check that right now
            </h3>
            <p>
              {ask.interrupted
                ? "Your task was interrupted."
                : "I couldn’t confirm the latest information."}{" "}
              Check again before making a change.
            </p>
            <div className="ask-actions">
              <button type="button" onClick={ask.retry}>
                Check again
              </button>
              {setup?.can_interview && <a href="/review">Review my choices</a>}
            </div>
          </>
        )}
        {view && (
          <section
            data-ask-journey={view.journey ?? "unknown"}
            key={view.request_id}
          >
            <h3 ref={result} tabIndex={-1}>
              {view.title}
            </h3>
            {reply.message && (
              <p className="ask-saved" role="status">
                {reply.message}
              </p>
            )}
            <AskChoices
              csrf={csrf}
              view={view}
              submit={submit}
              commit={ask.commit}
              cancel={cancel}
              close={close}
            />
            <div className="ask-actions">
              {unmatched && (
                <button className="solid" type="button" onClick={showExamples}>
                  Show examples
                </button>
              )}
              {view.options?.map((o) => (
                <button
                  type="button"
                  key={o.label}
                  onClick={() => submit(o.text, o)}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <div className="ask-links">
              {view.journey === "J13" && setup && (
                <>
                  {view.reportFirst && report}
                  {setup.can_interview &&
                    safetyLink("block-accounts", "Block a member")}
                  {!view.reportFirst && report}
                </>
              )}
              {view.journey === "J14" && (
                <a href="/permissions">Review or withdraw access</a>
              )}
              {permittedLink &&
                view.journey &&
                !view.draft &&
                !view.planning &&
                !(setup && view.journey === "J13") && (
                  <a
                    href={permittedLink}
                    onClick={
                      view.direct === location.pathname
                        ? (e) => {
                            e.preventDefault();
                            close();
                            if (pause)
                              requestAnimationFrame(() =>
                                document
                                  .getElementById("pause-choices")
                                  ?.focus(),
                              );
                            if (plan) {
                              const title =
                                document.getElementById("plan-heading");
                              if (title) focusDraft(title);
                            }
                          }
                        : undefined
                    }
                  >
                    {view.kind === "unavailable" && permittedLink === "/home"
                      ? "Back to Home"
                      : permittedLink === "/setup"
                        ? "Continue setup"
                        : direct[view.journey]}
                    <ArrowRightIcon aria-hidden />
                  </a>
                )}
              {!view.decision &&
                !view.travel &&
                view.unchanged_travel_minutes === undefined &&
                !unmatched && (
                  <button type="button" className="text" onClick={cancel}>
                    Cancel
                  </button>
                )}
            </div>
          </section>
        )}
        <div className="ask-protected">
          <LockClosedIcon aria-hidden /> Keep codes and evidence in protected
          forms.
        </div>
        <div className="ask-direct">
          {setup ? (
            <>
              <a href="/help">Help</a>
              {view?.journey !== "J13" && (
                <a href="/help/safety">Block or report</a>
              )}
              <a href="/me">Account</a>
            </>
          ) : (
            <>
              <a href="/join">Account recovery</a>
              <a href="/privacy">Privacy</a>
            </>
          )}
        </div>
      </div>
      {voice !== "microphone" && voice !== "review" && (
        <div className="ask-bottom">
          {voice !== "idle" && (
            <div className="ask-voice">
              <span role="status">
                {voice === "checking"
                  ? "Checking permission…"
                  : voice === "denied"
                    ? "Voice is unavailable. You can still type."
                    : voice === "sample"
                      ? offline && clip
                        ? "Fictional audio · Offline · No microphone"
                        : "Silent example · Text only"
                      : voice === "listening"
                        ? clip
                          ? "Transcribing fictional audio offline…"
                          : "Preparing the transcript…"
                        : "Transcript ready. Edit it or ask."}
              </span>
              {voice === "sample" && (
                <>
                  <select
                    ref={selector}
                    aria-label="Simulated question"
                    value={clip || question.label}
                    onChange={(e) => {
                      const selected = questions[e.currentTarget.selectedIndex];
                      if (selected) {
                        setQuestion(selected);
                        setClip("");
                      } else setClip(e.currentTarget.value);
                    }}
                  >
                    {questions.map((q) => (
                      <option key={q.label}>{q.label}</option>
                    ))}
                    {offline &&
                      ["gb", "us"].flatMap((v) =>
                        Array.from({ length: 65 }, (_, i) => {
                          const id = `U${String(i + 1).padStart(2, "0")}`;
                          const val = `${v}/${id}`;
                          return (
                            <option key={val} value={val}>
                              Offline · {v === "gb" ? "Daniel" : "Samantha"} ·{" "}
                              {id}
                            </option>
                          );
                        }),
                      )}
                  </select>
                  <button
                    type="button"
                    disabled={!!text}
                    onClick={showTranscript}
                  >
                    {clip ? "Transcribe clip" : "Show transcript"}
                  </button>
                </>
              )}
              {voice === "listening" && (
                <button type="button" onClick={() => recover()}>
                  Stop
                </button>
              )}
              <button type="button" className="text" onClick={() => recover()}>
                Type instead
              </button>
            </div>
          )}
          <form
            className="ask-compose"
            onSubmit={(e) => {
              e.preventDefault();
              submit(text);
            }}
          >
            <input
              ref={field}
              type="text"
              aria-label="Ask Shero"
              placeholder="Ask Shero"
              enterKeyHint="send"
              value={text}
              autoComplete="off"
              maxLength={500}
              onChange={(e) => {
                decoding.current?.abort();
                setText(e.target.value);
                generation.current++;
                setVoice("idle");
              }}
            />
            {setup && (
              <button
                type="button"
                aria-label="Start voice"
                disabled={
                  busy ||
                  voice === "listening" ||
                  voice === "checking" ||
                  (!!text && !setup.mic_grant)
                }
                onClick={voiceStart}
              >
                <svg
                  width="22"
                  height="22"
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                >
                  <rect x="9" y="2" width="6" height="13" rx="3" />
                  <path d="M5 11a7 7 0 0014 0M12 18v4M9 22h6" />
                </svg>
              </button>
            )}
            <button
              type="submit"
              className="solid"
              aria-label="Ask"
              disabled={busy || !text.trim()}
            >
              <ArrowUpIcon aria-hidden />
            </button>
          </form>
        </div>
      )}
    </dialog>
  );
}
