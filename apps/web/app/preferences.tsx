"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRightIcon, LockClosedIcon } from "@radix-ui/react-icons";
import {
  genders,
  windows,
  zones,
  type CandidateSettings,
  type MeetingChecks,
  type SearchSettings,
} from "../../../packages/contracts/candidates";
import {
  dcCalendarDay,
  fittingChoices,
} from "../../../packages/domain/candidates";
import {
  Confirm,
  Issue,
  Modal,
  Next,
  focusHeading,
  request,
  useApp,
} from "./shared";
import "./preferences.css";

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
    windows_through: one("windows_through") || null,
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

type Preview = {
  data: SearchSettings;
  checks: MeetingChecks;
};

function Summary({
  preview: { data, checks },
  edit,
  confirm,
}: {
  preview: Preview;
  edit: (field?: "zones" | "windows") => void;
  confirm: () => void;
}) {
  const fit = fittingChoices(
    data,
    checks.approved,
    new Date(checks.checked_at),
  );
  const blocked = fit.zones?.length === 0 || fit.windows?.length === 0;
  const unknown = !fit.zones || !fit.windows;
  const outside = data.zones.filter((key) => !fit.zones?.includes(key));
  const unavailable = data.windows.filter((key) => !fit.windows?.includes(key));
  const areas = (keys: SearchSettings["zones"]) => keys.map(area).join(", ");
  const times = (keys: SearchSettings["windows"]) =>
    keys.map((key) => windows[key]).join(" · ");
  return (
    <Modal
      title={blocked ? "Check your meeting choices" : "Use for matching?"}
      close={() => edit()}
    >
      <div className="preference-review">
        <div>
          <strong>From {area(data.home_zone)}</strong>
          {fit.zones ? (
            <>
              <span className="small">
                Demo travel limit · {checks.approved.travel_limit}
              </span>
              {!!fit.zones.length && (
                <span>Fits your travel limit · {areas(fit.zones)}</span>
              )}
              {!!outside.length && (
                <span className="outside">
                  Outside your travel limit · {areas(outside)}
                </span>
              )}
            </>
          ) : (
            <span>
              {areas(data.zones)}. No travel limit approved for matching.
            </span>
          )}
          <button className="text" type="button" onClick={() => edit("zones")}>
            Edit areas
          </button>
        </div>
        <div>
          <strong>Weekly times · DC</strong>
          {data.windows_through && (
            <span>
              Through {data.windows_through} in DC. Search pauses after your
              last available time.
            </span>
          )}
          {fit.windows ? (
            <>
              <span className="small">
                {checks.approved.availability} · Next 14 days
              </span>
              {!!fit.windows.length && (
                <span>Fits your availability · {times(fit.windows)}</span>
              )}
              {!!unavailable.length && (
                <span className="outside">
                  Outside your availability · {times(unavailable)}
                </span>
              )}
            </>
          ) : (
            <span>
              {times(data.windows)}. No availability approved for matching.
            </span>
          )}
          <button
            className="text"
            type="button"
            onClick={() => edit("windows")}
          >
            Edit times
          </button>
        </div>
        <div>
          <strong>
            {title(data.gender)}, age {data.age}
          </strong>
          <span>
            Smoking ·{" "}
            {data.smokes === "unknown" ? "Unanswered" : title(data.smokes)}
          </span>
          <span>
            Open to meeting {data.partners.map(title).join(", ")}. Ages{" "}
            {data.min_age}–{data.max_age}.
          </span>
        </div>
      </div>
      <p className="small">
        {blocked
          ? "You can save these choices. Search stays off until at least one area and one time fit."
          : unknown
            ? "You can save these choices and review your essentials later. Search stays off."
            : "Only matching areas and times can be used. Check your search status on Home."}{" "}
        All selections stay private. Changes may close a pending introduction.
      </p>
      <Next onClick={confirm}>
        {blocked
          ? "Allow matching and keep search off"
          : "Confirm and allow matching"}
      </Next>
      <button type="button" className="text" onClick={() => edit()}>
        Keep editing
      </button>
    </Modal>
  );
}

export function Preferences({ initial }: { initial: CandidateSettings }) {
  const [saved, setSaved] = useState(initial);
  const [preview, setPreview] = useState<Preview | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const { write, run } = useApp();
  const current = saved.settings;
  const save = (choice: Preview | null) => {
    setPreview(null);
    run(
      async () => {
        setSaved(
          await write<CandidateSettings>("me/candidates", {
            expected_profile_revision: saved.profile_revision,
            settings: choice?.data ?? null,
            expected_checks_revision: choice?.checks.revision,
          }),
        );
        focusHeading();
      },
      choice ? "Private preferences saved" : "Matching preferences removed",
    );
  };
  function check(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = readChoices(e.currentTarget);
    if (!data) return;
    run(async () => {
      const checks = await request<MeetingChecks>("me/candidates/checks");
      if (checks.profile_revision !== saved.profile_revision)
        throw new Issue("STALE", 409);
      if (
        data.windows_through &&
        data.windows_through < dcCalendarDay(new Date(checks.checked_at))
      ) {
        const field = form.current?.querySelector<HTMLInputElement>(
          '[name="windows_through"]',
        );
        field?.setCustomValidity(
          "Choose today or a later date in Washington, DC. Clear the date to repeat weekly.",
        );
        field?.reportValidity();
        field?.setCustomValidity("");
        return;
      }
      setPreview({ data, checks });
    });
  }
  function edit(field?: "zones" | "windows") {
    setPreview(null);
    requestAnimationFrame(() => {
      const target = form.current?.querySelector<HTMLElement>(
        field ? `[name="${field}"]` : 'button[type="submit"]',
      );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    });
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
      <form
        className="meeting-preferences"
        ref={form}
        key={saved.profile_revision}
        onSubmit={check}
      >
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
          <label>
            Last available date (optional)
            <input
              type="date"
              name="windows_through"
              aria-describedby="last-window"
              defaultValue={current?.windows_through ?? ""}
            />
          </label>
          <p className="small" id="last-window">
            Include this day in Washington, DC. Search pauses after the last
            time that fits. Leave blank if these times repeat every week.
          </p>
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
        <Summary preview={preview} edit={edit} confirm={() => save(preview)} />
      )}
    </>
  );
}
