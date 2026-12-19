"use client";

import { useRef, useState } from "react";
import { ArrowDownIcon, LockClosedIcon } from "@radix-ui/react-icons";
import type { Fact } from "../../../packages/contracts/interview";
import type { portraitPreview } from "../../../packages/db/portrait";
import { useCurrent } from "./introductions";
import { Portrait } from "./setup";
import { Modal, request, useApp } from "./shared";
import "./review-summary.css";

// Use only short, validated fields in the owner's recap. Private free text,
// conflicting claims and unrecognized values stay in the source list.
function sentence(f: Fact) {
  if (f.uncertain || f.private_only) return;
  switch (f.field) {
    case "running_day":
      return `You run on ${f.value}s.`;
    case "travel_limit":
      return `You can travel ${f.value} for a date.`;
    case "relationship_intent":
      if (f.value === "A committed relationship")
        return "You’re looking for a committed relationship.";
      break;
    case "availability":
      return `Time to meet · ${f.value}`;
  }
}

export function Recap({ facts }: { facts: Fact[] }) {
  const items = facts
    .flatMap((f) => {
      const line = sentence(f);
      return line ? [{ id: f.fact_id, label: f.label, line }] : [];
    })
    .slice(0, 3);
  if (!items.length)
    return (
      <p>
        Your answers are saved. Check each suggestion before you use or share
        it.
      </p>
    );
  return (
    <section className="recap" aria-label="Your private summary">
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Only you · Check my notes
      </div>
      {items.map(({ id, label, line }) => (
        <a
          key={id}
          href={`#fact-${id}`}
          aria-label={`${line} See source for ${label}`}
        >
          {line} <ArrowDownIcon aria-hidden />
        </a>
      ))}
      <p className="small">
        Select a line to check your words. Matching and sharing are separate
        choices.
      </p>
    </section>
  );
}

const path = "me/profile/portrait";
type Preview = Awaited<ReturnType<typeof portraitPreview>>;

function PortraitContent({ initial }: { initial: Preview }) {
  const { value, fallback } = useCurrent(initial, path);
  if (fallback) return fallback;
  return (
    <>
      <p className="small">
        Only the words and photos you approved can appear here. This preview
        doesn’t send anything.
      </p>
      <div className="portrait-preview" data-testid="portrait-content">
        {value.photos.length ? (
          <div className="portrait-samples">
            {value.photos.map((f) => (
              <div key={f} role="img" aria-label={`Shared ${f} portrait`}>
                <Portrait fixture={f} />
              </div>
            ))}
          </div>
        ) : (
          <p>No photos approved.</p>
        )}
        {value.wording.length ? (
          value.wording.map((line) => (
            <p className="portrait-line" key={line}>
              {line}
            </p>
          ))
        ) : (
          <p>No wording approved.</p>
        )}
      </div>
      <p className="small">
        A shared community can appear only if you both allow it. Reasons for a
        specific introduction need a separate review.
      </p>
      <a className="text" href="/setup/photos">
        Manage photos
      </a>
    </>
  );
}

export function PortraitButton() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const { run, busy } = useApp();
  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => setPreview(await request<Preview>(path)))
        }
      >
        Preview introduction
      </button>
      {preview && (
        <Modal
          title="What someone could see"
          close={() => {
            setPreview(undefined);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        >
          <PortraitContent initial={preview} />
        </Modal>
      )}
    </>
  );
}
