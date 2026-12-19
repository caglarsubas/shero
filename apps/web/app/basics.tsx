"use client";

import { useRef, useState } from "react";
import { options } from "../../../packages/contracts/basics";
import { Next, useApp } from "./shared";

const fields = [
  ["intent", "What are you looking for?"],
  ["availability", "When could you meet?"],
  ["travel", "How far would you travel?"],
] as const;

export function Basics() {
  const { run, write, busy } = useApp();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const turn = useRef<string | null>(null);
  const basics = Object.fromEntries(
    Object.entries(choices).filter(([, value]) => value),
  );
  return (
    <>
      <p className="kicker">Optional · Before the interview</p>
      <h1 tabIndex={-1}>Start with the practical bits</h1>
      <p>
        Choose any answers that fit. Leave the rest for the conversation. You’ll
        review each detail before it can be used.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            turn.current ??= crypto.randomUUID();
            await write("interviews", { basics, client_turn_id: turn.current });
            location.replace("/interview");
          });
        }}
      >
        {fields.map(([key, label]) => (
          <label key={key}>
            {label}
            <select
              value={choices[key] ?? ""}
              disabled={busy}
              onChange={(e) => {
                turn.current = null;
                setChoices({ ...choices, [key]: e.target.value });
              }}
            >
              <option value="">Leave for later</option>
              {options[key].map((sentence) => (
                <option key={sentence}>{sentence}</option>
              ))}
            </select>
          </label>
        ))}
        <Next type="submit" disabled={!Object.keys(basics).length}>
          Save and continue
        </Next>
        <a className="text" href="/interview">
          Skip the form without saving
        </a>
      </form>
    </>
  );
}
