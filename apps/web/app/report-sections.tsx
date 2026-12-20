"use client";

import { useState, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  LockClosedIcon,
  MinusIcon,
  PlusIcon,
} from "@radix-ui/react-icons";
import {
  sectionTitles,
  type ReportSection,
  type SectionKey,
} from "../../../packages/contracts/report";
import { Modal, useApp } from "./shared";

const labels = {
  tentative: "Tentative observation",
  requirement: "Confirmed requirement",
  paraphrase: "In Shero’s words",
  question: "A question to consider",
  member: "Your wording",
};

const date = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/New_York",
});

function Sources({ section }: { section: ReportSection }) {
  const [visible, setVisible] = useState(false);
  const id = `words-${section.key}`;
  return (
    <>
      <button
        className="text"
        type="button"
        aria-controls={id}
        aria-expanded={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? "Hide my words" : "See my words"}
        {visible ? (
          <ChevronUpIcon aria-hidden />
        ) : (
          <ChevronDownIcon aria-hidden />
        )}
      </button>
      <div id={id} hidden={!visible}>
        {visible &&
          section.evidence.map((source) => (
            <div className="passage-source" key={source.fact_id}>
              <div className="kicker">Your words · Exact quote</div>
              <blockquote>“{source.quote}”</blockquote>
              <p className="small">
                Source expires{" "}
                <time dateTime={source.source_expires_at}>
                  {date.format(new Date(source.source_expires_at))}
                </time>
              </p>
              <a className="text" href={`/review#fact-${source.fact_id}`}>
                Correct the source
              </a>
            </div>
          ))}
      </div>
    </>
  );
}

function Passage({
  section,
  edit,
  remove,
  skip,
}: {
  section: ReportSection;
  edit: (text: string) => void;
  remove: () => void;
  skip: () => void;
}) {
  const { busy } = useApp();
  const [removing, setRemoving] = useState(false);
  if (section.state === "removed")
    return (
      <p className="small">
        You removed this passage. Your original answers are still in your
        review.
      </p>
    );
  if (section.state === "open")
    return (
      <>
        <p className="small">
          There isn’t enough clear information here yet. You can skip this
          section and keep searching.
        </p>
        <button type="button" onClick={skip}>
          Skip
        </button>
      </>
    );
  return (
    <>
      <div className="kicker">
        {section.edited ? labels.member : section.kind && labels[section.kind]}
      </div>
      <p className="passage-text">{section.observation}</p>
      {section.question && (
        <p className="passage-question">{section.question}</p>
      )}
      <Sources section={section} />
      <div className="row passage-actions">
        <button
          id={`edit-${section.key}`}
          type="button"
          disabled={busy}
          onClick={() => edit(section.observation ?? "")}
        >
          Edit this passage
        </button>
        <button
          type="button"
          disabled={busy}
          className="text danger"
          aria-haspopup="dialog"
          onClick={(event) => {
            // WebKit may leave focus on a different element after a pointer click.
            event.currentTarget.focus({ preventScroll: true });
            setRemoving(true);
          }}
        >
          Remove
        </button>
      </div>
      {removing && (
        <Modal title="Remove this passage?" close={() => setRemoving(false)}>
          <p>
            This removes the passage from “{sectionTitles[section.key]}”,
            including any edit you made. Your answers, the rest of your report
            and your search stay the same.
          </p>
          <div className="row confirm-actions">
            <button type="button" onClick={() => setRemoving(false)}>
              Cancel
            </button>
            <button
              className="danger"
              type="button"
              disabled={busy}
              onClick={() => {
                setRemoving(false);
                remove();
              }}
            >
              Remove passage
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function focusSection(key: SectionKey) {
  const trigger = document.getElementById(`heading-${key}`);
  trigger?.focus({ preventScroll: true });
  trigger?.scrollIntoView({ block: "start", behavior: "instant" });
}

export function ReportSections({
  sections,
  initial,
  editing,
  edit,
  remove,
  editor,
}: {
  sections: ReportSection[];
  initial?: SectionKey;
  editing: boolean;
  edit: (key: SectionKey, text: string) => void;
  remove: (key: SectionKey) => void;
  editor: ReactNode;
}) {
  const { busy } = useApp();
  const [expanded, setExpanded] = useState(!!initial);
  const [selected, setSelected] = useState(initial);
  const locked = editing || busy;
  // Move focus with this render. A later frame could steal the next
  // keystroke from a member already moving on to another section.
  const focus = useRef<SectionKey | "contents" | undefined>(initial);
  useLayoutEffect(() => {
    if (locked || !focus.current) return;
    const target = focus.current;
    focus.current = undefined;
    if (target !== "contents") return focusSection(target);
    const title = document.getElementById("sections-title");
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: "start", behavior: "instant" });
  });
  function explore() {
    focus.current = expanded ? undefined : "contents";
    setExpanded(!expanded);
    setSelected(undefined);
  }
  function toggle(key: SectionKey) {
    focus.current = key;
    setSelected(selected === key ? undefined : key);
  }
  return (
    <>
      <button
        type="button"
        className="primary"
        aria-expanded={expanded}
        aria-controls="report-sections"
        disabled={locked}
        onClick={explore}
      >
        {expanded ? "Close sections" : "Explore my report"}
        {expanded ? (
          <ChevronUpIcon aria-hidden />
        ) : (
          <ChevronDownIcon aria-hidden />
        )}
      </button>
      <section
        hidden={!expanded}
        id="report-sections"
        aria-labelledby="sections-title"
      >
        <div className="kicker">
          <LockClosedIcon aria-hidden /> Private report
        </div>
        <h2 id="sections-title" tabIndex={-1}>
          Your ten sections
        </h2>
        <p className="small">
          Choose any section. You can skip questions, check your words or change
          a passage without affecting your search.
        </p>
        {expanded &&
          sections.map((section, index) => {
            const { key, state } = section;
            const open = selected === key;
            const status =
              state === "open"
                ? "Still open"
                : state === "removed"
                  ? "Removed"
                  : section.edited && !open
                    ? "Your wording"
                    : null;
            return (
              <div key={key} className="report-section" id={`section-${key}`}>
                <h3>
                  <button
                    id={`heading-${key}`}
                    type="button"
                    className="section-toggle"
                    aria-expanded={open}
                    aria-controls={`passage-${key}`}
                    aria-labelledby={`title-${key}`}
                    aria-describedby={status ? `state-${key}` : undefined}
                    disabled={locked}
                    onClick={() => toggle(key)}
                  >
                    <span aria-hidden="true" className="section-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>
                      <span id={`title-${key}`}>{sectionTitles[key]}</span>
                      {status && (
                        <span id={`state-${key}`} className="section-status">
                          {status}
                        </span>
                      )}
                    </span>
                    {open ? (
                      <MinusIcon aria-hidden />
                    ) : (
                      <PlusIcon aria-hidden />
                    )}
                  </button>
                </h3>
                <div id={`passage-${key}`} className="passage" hidden={!open}>
                  {open &&
                    (editor ?? (
                      <Passage
                        section={section}
                        edit={(text) => edit(key, text)}
                        remove={() => remove(key)}
                        skip={() => toggle(key)}
                      />
                    ))}
                </div>
              </div>
            );
          })}
      </section>
    </>
  );
}
