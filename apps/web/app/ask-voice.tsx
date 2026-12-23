"use client";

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
  retry,
  type,
  cancel,
  ask,
}: {
  heard: string;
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
  const changed = !!words(draft) && words(draft) !== words(heard);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  return (
    <form
      className="ask-transcript"
      onSubmit={(event) => {
        event.preventDefault();
        if (!changed || submitted.current || document.hidden) return;
        submitted.current = true;
        ask(draft.trim());
      }}
    >
      <h3 ref={title} tabIndex={-1}>
        Did I hear you right?
      </h3>
      <p id="ask-uncertain">
        I’m unsure of the words. Edit the question or try again. Nothing has
        been sent.
      </p>
      <label className="ask-label">
        What I heard
        <textarea
          aria-describedby="ask-uncertain"
          autoComplete="off"
          spellCheck={false}
          rows={2}
          maxLength={500}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[\r\n]+/g, " "))}
        />
      </label>
      <div className="ask-actions">
        <button type="button" onClick={retry}>
          Retry
        </button>
        <button type="button" onClick={type}>
          Type instead
        </button>
      </div>
      <div className="ask-actions">
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button className="solid" type="submit" disabled={!changed}>
          Ask
        </button>
      </div>
    </form>
  );
}
