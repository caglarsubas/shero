"use client";

import { resolveIntent } from "../../../packages/providers/ask";
import { reviewKind } from "../../../packages/providers/ask-scope";
import { useLayoutEffect, useRef, useState } from "react";

// Scripted recognizer results only. The question the speaker intended is
// deliberately absent from uncertain results. Only the member can supply it.
export const questions = [
  {
    label: "Running",
    text: "What would someone see about my running?",
    uncertain: false,
  },
  {
    label: "Travel · unclear speech",
    text: "Good folks tell how far I travel.",
    uncertain: true,
  },
  {
    label: "Jogging · unclear speech",
    text: "Good folks tell that I jog.",
    uncertain: true,
  },
  {
    label: "Visibility · unclear speech",
    text: "Is my jog invisible?",
    uncertain: true,
  },
];

function words(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.join(" ");
}

export function TranscriptReview({
  heard,
  scripted,
  microphone = false,
  retry,
  type,
  cancel,
  ask,
}: {
  heard: string;
  scripted: boolean;
  microphone?: boolean;
  retry: () => void;
  type: () => void;
  cancel: () => void;
  ask: (text: string) => void;
}) {
  // This draft lives only in the review. Close, withdrawal, backgrounding
  // or switching input destroys it. Never move the raw result into Ask.
  const [draft, setDraft] = useState(heard);
  const title = useRef<HTMLHeadingElement>(null);
  const submitted = useRef(false);
  const edited = !!words(draft) && words(draft) !== words(heard);
  const kind = scripted && !edited ? "unclear" : reviewKind(draft);
  const canAsk = kind === "read";
  const typeOnly = kind === "change" || kind === "outside";
  const intent = kind === "outside" ? resolveIntent(draft) : undefined;
  const commute = intent?.journey === "J04" && intent.trip === "commute";
  const message = {
    read: edited
      ? "Check your edit before asking."
      : "Check the words before asking.",
    change: "Type this change instead. Voice only checks visibility.",
    outside: commute
      ? "Voice can’t check commute visibility. Type your question in Ask Shero."
      : "I can’t check this by voice. Type your question instead.",
    private: "Remove private details to ask about visibility.",
    unclear: "Check the words. Edit the question or try again.",
  }[kind];
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  return (
    <form
      className="ask-transcript"
      data-kind={kind}
      data-input={microphone ? "microphone" : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (!canAsk || submitted.current || document.hidden) return;
        submitted.current = true;
        ask(draft.trim());
      }}
    >
      <h3 ref={title} tabIndex={-1}>
        {typeOnly
          ? "Continue by typing"
          : kind === "private"
            ? "Keep details private"
            : kind === "unclear"
              ? "Did I hear you right?"
              : "Check the transcript"}
      </h3>
      <p id="ask-uncertain" role="status">
        {message}{" "}
        {microphone
          ? "Microphone off. You haven’t asked Shero yet."
          : "Nothing has been sent."}
      </p>
      <label className="ask-label">
        What I heard
        <textarea
          aria-describedby="ask-uncertain"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          rows={2}
          maxLength={500}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[\r\n]+/g, " "))}
        />
      </label>
      {microphone ? (
        <div className="ask-actions mic-options">
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button type="button" onClick={type}>
            Type instead
          </button>
          {!typeOnly && (
            <>
              <button type="button" onClick={retry}>
                Retry
              </button>
              <button className="solid" type="submit" disabled={!canAsk}>
                Ask
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="ask-actions">
            {!typeOnly && (
              <button type="button" onClick={retry}>
                Retry
              </button>
            )}
            <button
              type="button"
              className={typeOnly ? "solid" : undefined}
              onClick={type}
            >
              Type instead
            </button>
            {typeOnly && (
              <button type="button" onClick={cancel}>
                Cancel
              </button>
            )}
          </div>
          {!typeOnly && (
            <div className="ask-actions">
              <button type="button" onClick={cancel}>
                Cancel
              </button>
              <button className="solid" type="submit" disabled={!canAsk}>
                Ask
              </button>
            </div>
          )}
        </>
      )}
    </form>
  );
}
