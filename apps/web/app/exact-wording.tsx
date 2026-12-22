"use client";

import { Cross2Icon } from "@radix-ui/react-icons";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { Fact } from "../../../packages/contracts/interview";
import {
  runningDifference,
  sharedReason,
} from "../../../packages/domain/reasons";
import { useApp } from "./shared";

export function expectedUses(fact: Fact) {
  return { matching: fact.use_for_matching, sharing: fact.share_allowed };
}

// Only the pair writer can decide whether this text is actually presented.
export function JointWording({
  fact,
  wording,
}: {
  fact: Fact;
  wording: string;
}) {
  const reason = sharedReason(fact.field, wording);
  if (!reason) return null;
  return (
    <div className="joint-wording">
      <strong>If you both approve it</strong>
      <p>“{reason}”</p>
      {fact.field === "running_day" && (
        <>
          <p className="small">If your schedules differ, Shero may say</p>
          <p className="small">“{runningDifference}”</p>
        </>
      )}
      <p className="small">
        Both people must allow matching and sharing, and the introduction must
        still qualify.
      </p>
    </div>
  );
}

export function ExactWording({
  fact,
  wording,
  enableMatching,
  deadline,
  close,
  approve,
}: {
  fact: Fact;
  wording: string;
  enableMatching: boolean;
  deadline: string;
  close: () => void;
  approve: () => void;
}) {
  const { busy } = useApp();
  const heading = useId();
  const panel = useRef<HTMLDialogElement>(null);
  const reading = useRef<HTMLElement>(null);
  const [cue, setCue] = useState("Preview · No changes yet");
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    const dialog = panel.current;
    const scroll = reading.current;
    if (!dialog || !scroll) return;
    dialog.showModal();
    // The title, disclosure and both decisions scroll together. Only the
    // exit and a visual orientation cue remain outside the reading area.
    const orient = () => {
      const last = scroll.scrollHeight - scroll.clientHeight;
      setCue(
        last <= 1
          ? "Preview · No changes yet"
          : scroll.scrollTop < last - 1
            ? "More below ↓"
            : "See above ↑",
      );
    };
    const observer = new ResizeObserver(orient);
    observer.observe(scroll);
    if (scroll.firstElementChild) observer.observe(scroll.firstElementChild);
    scroll.addEventListener("scroll", orient);
    orient();
    return () => {
      scroll.removeEventListener("scroll", orient);
      observer.disconnect();
      dialog.close();
    };
  }, []);
  useLayoutEffect(() => {
    // A browser Back dismisses this read-only step. The history entry has
    // no answer, permission or action to replay on Forward.
    const key = crypto.randomUUID();
    const href = location.href;
    history.pushState(
      { ...history.state, reviewPreview: key },
      "",
      location.href,
    );
    let navigated = false;
    const leave = () => {
      navigated = true;
      dismiss.current();
    };
    window.addEventListener("popstate", leave);
    window.addEventListener("hashchange", leave);
    return () => {
      window.removeEventListener("popstate", leave);
      window.removeEventListener("hashchange", leave);
      if (
        !navigated &&
        location.href === href &&
        history.state?.reviewPreview === key
      )
        history.back();
    };
  }, []);
  return (
    <dialog
      className="wording-dialog"
      ref={panel}
      aria-labelledby={heading}
      onCancel={close}
    >
      <div className="wording-tools">
        <span aria-hidden="true">{cue}</span>
        <button
          type="button"
          className="icon"
          aria-label="Close"
          onClick={close}
        >
          <Cross2Icon aria-hidden />
        </button>
      </div>
      <section
        ref={reading}
        className="wording-scroll"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: The independent scroll area must accept keyboard navigation.
        tabIndex={0}
        aria-label="Exact wording preview"
      >
        <div>
          <h2 id={heading}>
            {enableMatching ? "Before you match" : "Before you share"}
          </h2>
          <div className="portrait-sentence">
            <p>“{wording}”</p>
            <p className="small">
              A reviewer and the person you’re introduced to may see this in
              your portrait.
            </p>
          </div>
          <p className="small">
            Your original answer and reflection stay private.
            {fact.field === "running_day" && " The exact day stays private."}
          </p>
          <p className="small">{deadline}</p>
          {enableMatching && (
            <p className="small">The sharing end date stays the same.</p>
          )}
          {enableMatching || fact.use_for_matching ? (
            <JointWording fact={fact} wording={wording} />
          ) : (
            <p>
              Matching stays off. This line can’t be used as a shared reason.
            </p>
          )}
          <p className="small">
            {enableMatching
              ? "You’re allowing matching. Your portrait stays the same."
              : fact.use_for_matching
                ? "Matching stays on."
                : ""}{" "}
            Photos stay the same.
          </p>
          <p className="wording-consequence">
            A pending introduction may close for review.
          </p>
          <div className="wording-actions">
            <button type="button" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="solid"
              disabled={busy}
              onClick={approve}
            >
              {enableMatching ? "Confirm for matching" : "Allow this wording"}
            </button>
          </div>
        </div>
      </section>
    </dialog>
  );
}
