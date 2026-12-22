"use client";

import { useRef, useState } from "react";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  EyeOpenIcon,
} from "@radix-ui/react-icons";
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
  if (facts.length < 2) return null;
  return (
    <section className="recap" aria-label="Your private summary">
      {items.map(({ id, label, line }) => (
        <a
          key={id}
          href={`#fact-${id}`}
          aria-label={`${line} See source for ${label}`}
        >
          {line} <ArrowDownIcon aria-hidden />
        </a>
      ))}
      {items.length < facts.length && (
        <label>
          All details
          <select
            value=""
            onChange={(event) => {
              if (event.target.value)
                location.hash = `fact-${event.target.value}`;
            }}
          >
            <option value="">Choose a detail ({facts.length})</option>
            {facts.map((f) => (
              <option key={f.fact_id} value={f.fact_id}>
                {f.label} · {f.confirmed ? "Confirmed" : "To check"}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}

const path = "me/profile/portrait";
type Preview = Awaited<ReturnType<typeof portraitPreview>>;

function PortraitContent({
  initial,
  close,
}: {
  initial: Preview;
  close: () => void;
}) {
  const { value, fallback } = useCurrent(initial, path);
  if (fallback) return fallback;
  return (
    <>
      <div className="portrait-preview" data-testid="portrait-content">
        {value.wording.map((line) => (
          <p className="portrait-line" key={line}>
            {line}
          </p>
        ))}
        {value.photos.length ? (
          <div className="portrait-samples">
            {value.photos.map((f) => (
              <div key={f} role="img" aria-label={`Shared ${f} portrait`}>
                <Portrait fixture={f} />
              </div>
            ))}
          </div>
        ) : (
          <p className="small">No photos approved.</p>
        )}
        {!value.wording.length && <p className="small">No wording approved.</p>}
      </div>
      <p className="small">
        Only approved words and photos appear here. This preview sends nothing.
        Each introduction has its own preview. A shared community needs both
        people’s approval. A shared reason needs both people’s permission to
        match and share.
      </p>
      <div className="portrait-return">
        <button type="button" className="primary" onClick={close}>
          Back to my choices <ArrowRightIcon aria-hidden />
        </button>
        <a className="text" href="/setup/photos">
          Manage photos
        </a>
      </div>
    </>
  );
}

export function PortraitButton({
  editorial = false,
  label = "Preview introduction",
}: {
  editorial?: boolean;
  label?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const { run, busy } = useApp();
  function close() {
    setPreview(undefined);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  return (
    <>
      <button
        ref={trigger}
        className={editorial ? "text view-portrait" : undefined}
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => setPreview(await request<Preview>(path)))
        }
      >
        {editorial ? (
          <>
            <EyeOpenIcon aria-hidden /> View portrait
          </>
        ) : (
          label
        )}
      </button>
      {preview && (
        <Modal title="What someone could see" close={close}>
          <PortraitContent initial={preview} close={close} />
        </Modal>
      )}
    </>
  );
}
