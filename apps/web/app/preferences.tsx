"use client";

import { useState, type FormEvent } from "react";
import { ArrowRightIcon, LockClosedIcon } from "@radix-ui/react-icons";
import {
  genders,
  windows,
  zones,
  type CandidateSettings,
  type SearchSettings,
} from "../../../packages/contracts/candidates";
import { Confirm, Modal, Next, focusHeading, useApp } from "./shared";

const title = (word: string) => word[0].toUpperCase() + word.slice(1);
const area = (name: string) => `${title(name)} DC`;
const timeLabels = Object.entries(windows);

function Age({
  name,
  label,
  initial,
}: {
  name: string;
  label: string;
  initial?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={18}
        max={120}
        required
        inputMode="numeric"
        name={name}
        defaultValue={initial}
      />
    </label>
  );
}

function Choices({
  name,
  prompt,
  options,
  chosen,
}: {
  name: string;
  prompt: string;
  options: [string, string][];
  chosen?: string[];
}) {
  return (
    <fieldset>
      <legend>{prompt}</legend>
      <div className="preference-grid">
        {options.map(([value, label]) => (
          <label key={value}>
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={chosen?.includes(value)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function readChoices(form: HTMLFormElement) {
  const fields = new FormData(form);
  const one = (name: string) => String(fields.get(name));
  const many = (name: string) => fields.getAll(name).map(String);
  const data: SearchSettings = {
    gender: one("gender") as SearchSettings["gender"],
    partners: many("partners") as SearchSettings["partners"],
    age: Number(one("age")),
    min_age: Number(one("min_age")),
    max_age: Number(one("max_age")),
    smokes: one("smokes") as SearchSettings["smokes"],
    home_zone: one("home_zone") as SearchSettings["home_zone"],
    zones: many("zones") as SearchSettings["zones"],
    windows: many("windows") as SearchSettings["windows"],
    time_zone: "America/New_York",
  };
  const invalid = (name: string, message: string) => {
    const input = form.querySelector<HTMLInputElement>(`[name="${name}"]`);
    input?.setCustomValidity(message);
    input?.reportValidity();
    input?.setCustomValidity("");
    return null;
  };
  if (!data.partners.length)
    return invalid("partners", "Choose at least one gender.");
  if (data.min_age > data.max_age)
    return invalid(
      "max_age",
      "Choose a maximum at least as high as the minimum.",
    );
  if (!data.zones.length)
    return invalid("zones", "Choose at least one meeting area.");
  if (!data.windows.length)
    return invalid("windows", "Choose at least one time you could meet.");
  return data;
}

export function Preferences({ initial }: { initial: CandidateSettings }) {
  const [saved, setSaved] = useState(initial);
  const [preview, setPreview] = useState<SearchSettings | null>(null);
  const { write, run } = useApp();
  const current = saved.settings;
  const save = (settings: SearchSettings | null) => {
    setPreview(null);
    run(
      async () => {
        setSaved(
          await write<CandidateSettings>("me/candidates", {
            expected_profile_revision: saved.profile_revision,
            settings,
          }),
        );
        focusHeading();
      },
      settings ? "Private preferences saved" : "Matching preferences removed",
    );
  };
  function check(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPreview(readChoices(e.currentTarget));
  }
  return (
    <>
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Private · Washington, DC
      </div>
      <h1 tabIndex={-1}>Who would you like to meet?</h1>
      <p>
        Use fictional details. These answers help Shero check both people’s
        requirements. They stay off introduction cards.
      </p>
      {current && (
        <div className="note">
          <strong>Saved for matching</strong>
          <p className="small">
            Review your choices below. Changes may close a pending introduction.
          </p>
          <a href="/home" className="text">
            Check readiness <ArrowRightIcon aria-hidden />
          </a>
        </div>
      )}
      <form key={saved.profile_revision} onSubmit={check}>
        <section>
          <h2>About you</h2>
          <div className="preference-pair">
            <label>
              My gender
              <select
                name="gender"
                required
                defaultValue={current?.gender ?? ""}
              >
                <option value="">Choose</option>
                {genders.map((gender) => (
                  <option key={gender} value={gender}>
                    {title(gender)}
                  </option>
                ))}
              </select>
            </label>
            <Age label="My age" name="age" initial={current?.age} />
          </div>
          <label>
            Do you smoke?
            <select
              name="smokes"
              required
              defaultValue={current?.smokes ?? "unknown"}
            >
              <option value="unknown">Prefer not to answer</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <p className="small">
            You can skip this. An unanswered question can’t satisfy a firm
            requirement.
          </p>
        </section>
        <section>
          <h2>People to consider</h2>
          <Choices
            name="partners"
            prompt="Genders I’m open to meeting"
            options={genders.map((gender) => [gender, title(gender)])}
            chosen={current?.partners}
          />
          <div className="preference-pair">
            <Age
              label="Minimum age"
              name="min_age"
              initial={current?.min_age}
            />
            <Age
              label="Maximum age"
              name="max_age"
              initial={current?.max_age}
            />
          </div>
        </section>
        <section>
          <h2>Where could you meet?</h2>
          <p>
            Choose broad areas. We also check the travel limit you confirmed in
            your review.
          </p>
          <label>
            My starting area
            <select
              name="home_zone"
              required
              defaultValue={current?.home_zone ?? ""}
            >
              <option value="">Choose an area</option>
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {area(zone)}
                </option>
              ))}
            </select>
          </label>
          <Choices
            name="zones"
            prompt="Meeting areas"
            options={zones.map((zone) => [zone, area(zone)])}
            chosen={current?.zones}
          />
        </section>
        <section>
          <h2>When are you free?</h2>
          <p>
            Choose at least one time that fits your confirmed availability in
            the next two weeks. Only choose times that work for you.
          </p>
          <Choices
            name="windows"
            prompt="Weekly times · Washington, DC"
            options={timeLabels}
            chosen={current?.windows}
          />
        </section>
        <Next type="submit">Review preferences</Next>
      </form>
      {current && (
        <Confirm
          label="Remove preferences"
          title="Stop using these preferences?"
          detail="This removes these answers and stops new proposals. A pending introduction may close. Your interview and other permissions stay as they are."
          action={() => save(null)}
        />
      )}
      <a href="/review" className="text">
        Review my details
      </a>
      {preview && (
        <Modal title="Use for matching?" close={() => setPreview(null)}>
          <p>
            {title(preview.gender)}, age {preview.age}. Smoking ·{" "}
            {preview.smokes === "unknown"
              ? "Unanswered"
              : title(preview.smokes)}
            .
          </p>
          <p>
            Open to meeting {preview.partners.map(title).join(", ")}. Ages{" "}
            {preview.min_age}–{preview.max_age}.
          </p>
          <p>
            From {area(preview.home_zone)} to{" "}
            {preview.zones.map(area).join(", ")}.
          </p>
          <p>
            {preview.windows.map((key) => windows[key]).join(" · ")} (DC time).
          </p>
          <p className="small">
            Shero can check these details privately. Changes may close a pending
            introduction. You’ll confirm readiness separately on Home.
          </p>
          <Next onClick={() => save(preview)}>Confirm and allow matching</Next>
          <button
            type="button"
            className="text"
            onClick={() => setPreview(null)}
          >
            Keep editing
          </button>
        </Modal>
      )}
    </>
  );
}
