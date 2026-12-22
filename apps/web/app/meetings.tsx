"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarIcon,
  CheckCircledIcon,
  LockClosedIcon,
} from "@radix-ui/react-icons";
import type {
  Again,
  Attendance,
  CheckIn,
  Choice,
  Planning,
  Quiet,
  SecondAttendance,
} from "../../../packages/contracts/meetings";
import type { Zone } from "../../../packages/contracts/candidates";
import {
  type AvailabilityDraft,
  focusDraft,
  useDraftDestination,
} from "./chat-draft";
import { useCurrent } from "./introductions";
import { Confirm, Next, focusHeading, useApp } from "./shared";
import { ReportConnection } from "./evidence";
import { SpokenCorrection } from "./voice";
import "./meetings.css";

const areas: Record<Zone, string> = {
  central: "Central DC",
  west: "West DC",
  east: "East DC",
};
type Save = (input: Record<string, unknown>, message: string) => void;

function useMeeting<T extends { revision: number }>(
  path: string,
  live: boolean,
) {
  const current = useCurrent<T | null>(null, path, live);
  const { refresh, value, change } = current;
  const { run, write, busy } = useApp();
  useEffect(() => {
    if (!busy && !value) void refresh();
  }, [refresh, busy, value]);
  function submit(
    input: Record<string, unknown>,
    message: string,
    done: () => void,
  ) {
    if (!value) return;
    run(async () => {
      await change(() =>
        write<T>(path, { ...input, expected_revision: value.revision }),
      );
      done();
    }, message);
  }
  return { ...current, submit };
}

function Availability({
  plan,
  save,
  cancel,
  nextWeek,
  draft,
}: {
  plan: Planning;
  save: Save;
  cancel: () => void;
  nextWeek: boolean;
  draft?: AvailabilityDraft;
}) {
  const [selected, setSelected] = useState(() => {
    const times = new Set(
      plan.offered?.windows.filter((id) =>
        plan.windows.some((item) => item.id === id),
      ),
    );
    if (draft) times.add(draft.date);
    return times;
  });
  const [zones, setZones] = useState(() => {
    const areas = new Set(plan.offered?.zones);
    if (draft) areas.add(draft.area);
    return areas;
  });
  const previous = plan.agreed || plan.suggestion;
  const times = [...selected]
    .sort((a, b) => (a === draft?.date ? -1 : b === draft?.date ? 1 : 0))
    .map((id) => plan.windows.find((w) => w.id === id)?.label);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!selected.size || !zones.size) return;
        save(
          { action: "offer", windows: [...selected], zones: [...zones] },
          "Availability saved",
        );
      }}
    >
      {draft && (
        <p className="note" role="status" id="availability-summary">
          Unsaved · {times.join(" / ") || "Choose a time"}
          <br />
          {[...zones].map((zone) => areas[zone]).join(", ") || "Choose an area"}
        </p>
      )}
      <p>
        Pick areas and times that work for you. Only overlapping options appear
        to both of you.
      </p>
      <fieldset>
        <legend>Where could you meet?</legend>
        <div className="meeting-choices">
          {plan.zones.map((zone) => (
            <label key={zone}>
              <input
                type="checkbox"
                checked={zones.has(zone)}
                onChange={(e) => {
                  const next = new Set(zones);
                  if (e.target.checked) next.add(zone);
                  else next.delete(zone);
                  setZones(next);
                }}
              />
              {areas[zone]}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="small">
        Choose at least one time. All dates and times are local to Washington,
        DC.
      </p>
      {([1, 2] as const).map((week) => (
        <details
          className="meeting-week"
          key={week}
          open={nextWeek ? week === 2 : week === 1}
        >
          <summary>Week {week}</summary>
          <div className="meeting-choices">
            {plan.windows
              .filter((item) => item.week === week)
              .map((item) => (
                <label key={item.id}>
                  <input
                    type="checkbox"
                    checked={selected.has(item.id)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(item.id);
                      else next.delete(item.id);
                      setSelected(next);
                    }}
                  />
                  {item.label}
                </label>
              ))}
          </div>
        </details>
      ))}
      <p className="small" role="status">
        {selected.size} {selected.size === 1 ? "time" : "times"} and{" "}
        {zones.size} {zones.size === 1 ? "area" : "areas"} selected
      </p>
      {previous && (
        <p>
          Updating your availability removes the current{" "}
          {plan.agreed ? "plan and its reminders" : "suggestion"}. You’ll both
          need to agree again.
        </p>
      )}
      <Next type="submit" disabled={!selected.size || !zones.size}>
        {previous ? "Replace with new availability" : "Save availability"}
      </Next>
      <button type="button" className="text" onClick={cancel}>
        Cancel edit
      </button>
    </form>
  );
}

function Suggest({ plan, save }: { plan: Planning; save: Save }) {
  const { busy } = useApp();
  const times = plan.windows.filter((item) =>
    plan.shared_windows.includes(item.id),
  );
  const timeInputs = useRef<HTMLFieldSetElement>(null);
  const [selection, setSelection] = useState<
    (Partial<Choice> & { revision: number }) | "cleared"
  >();
  const draft = selection === "cleared" ? undefined : selection;
  const when = times.find((slot) => slot.id === draft?.window);
  const where = plan.venues.find((venue) => venue.id === draft?.venue);
  // Polls can change the revision, and a time can expire even without a write.
  // Clear both inputs rather than transferring a choice to a different plan.
  if (
    draft &&
    (draft.revision !== plan.revision ||
      (draft.window && !when) ||
      (draft.venue && !where))
  )
    setSelection("cleared");
  function choose(choice: Partial<Choice>) {
    setSelection({ ...draft, ...choice, revision: plan.revision });
  }
  const ready = !!when && !!where;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        save(
          { action: "suggest", window: when.id, venue: where.id },
          "Plan suggested",
        );
      }}
    >
      <p role="status">
        {selection === "cleared"
          ? "Your draft was cleared because the options changed. Choose again when you’re ready."
          : `You can both meet in ${plan.shared_zones.map((zone) => areas[zone]).join(" or ")}. Choose a shared time and a public place.`}
      </p>
      <fieldset disabled={busy} ref={timeInputs}>
        <legend>Shared times · DC</legend>
        <div className="meeting-choices">
          {times.map((item) => (
            <label key={item.id}>
              <input
                type="radio"
                name="window"
                required
                value={item.id}
                checked={draft?.window === item.id}
                onChange={() => choose({ window: item.id })}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Suggested public places</legend>
        <p className="small">
          These places are fictional. You can also make your own plans.
        </p>
        {plan.quiet_first && (
          <p className="small">
            You asked for quieter places, so we’ve put those first.
          </p>
        )}
        <div className="meeting-choices venues">
          {plan.venues.map((venue) => (
            <label key={venue.id}>
              <input
                type="radio"
                name="venue"
                required
                value={venue.id}
                checked={draft?.venue === venue.id}
                onChange={() => choose({ venue: venue.id })}
              />
              <span>
                <strong>{venue.name}</strong>
                <span className="small">
                  {areas[venue.zone]} · {venue.detail}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <section className="note draft-plan" aria-label="Your draft plan">
        <div className="kicker">
          <LockClosedIcon aria-hidden /> Draft · Only you
        </div>
        <div role="status" aria-atomic="true">
          <h3>{where?.name ?? "Choose a public place"}</h3>
          {where && <p>{areas[where.zone]}</p>}
          <p className="plan-time">
            <CalendarIcon aria-hidden />
            {when?.label ?? "Choose a shared time"}
          </p>
        </div>
        <p className="small">
          The other person can agree or decline. Nothing is booked.
        </p>
        <Next type="submit" disabled={!ready}>
          Suggest this plan
        </Next>
        {ready && (
          <button
            type="button"
            className="text"
            disabled={busy}
            onClick={() => {
              timeInputs.current
                ?.querySelector<HTMLInputElement>("input:checked")
                ?.focus();
            }}
          >
            Change choices
          </button>
        )}
      </section>
    </form>
  );
}

function PlanSummary({
  readOnly,
  choice,
  plan,
  save,
}: {
  readOnly: boolean;
  choice: Choice;
  plan: Planning;
  save: Save;
}) {
  const { busy } = useApp();
  const venue = plan.venues.find((item) => item.id === choice.venue);
  const when = plan.windows.find((item) => item.id === choice.window);
  return (
    <>
      <div className="note meeting-summary">
        <div className="kicker">
          {plan.agreed
            ? "Agreed plan"
            : plan.suggested_by_me
              ? "Your suggestion"
              : "A plan to consider"}
        </div>
        <h3>{venue?.name}</h3>
        {venue && (
          <p>
            {areas[venue.zone]} · {venue.detail}
          </p>
        )}
        <p>
          <CalendarIcon aria-hidden /> {plan.agreed_label ?? when?.label}
        </p>
      </div>
      {readOnly ? null : plan.agreed ? (
        <>
          <p>
            Both of you agreed. No booking was made. Only you can tell us
            whether you met.
          </p>
          {plan.in_progress ? (
            <p className="small">This time window has started.</p>
          ) : plan.alerts_allowed || plan.reminder ? (
            <label>
              <input
                type="checkbox"
                checked={plan.reminder}
                disabled={busy}
                onChange={(e) =>
                  save(
                    { action: "reminder", allowed: e.target.checked },
                    "Reminder choice saved",
                  )
                }
              />
              Send me a discreet local reminder within 24 hours of this plan
            </label>
          ) : (
            <p className="small">
              For a reminder, check your <a href="/me#alerts">local alerts</a>{" "}
              and pause settings.
            </p>
          )}
        </>
      ) : (
        <>
          {plan.suggested_by_me ? (
            <p>Waiting for a response. This is still a suggestion.</p>
          ) : (
            <Next onClick={() => save({ action: "agree" }, "Plan agreed")}>
              Agree to this plan
            </Next>
          )}
          <button
            type="button"
            disabled={busy}
            className="text"
            onClick={() => save({ action: "decline" }, "Suggestion removed")}
          >
            {plan.suggested_by_me
              ? "Withdraw suggestion"
              : "Decline suggestion"}
          </button>
        </>
      )}
    </>
  );
}

export function PlanningPanel({ id, paused }: { id: string; paused: boolean }) {
  const {
    value: plan,
    submit,
    fallback,
  } = useMeeting<Planning>(`connections/${id}/plans`, true);
  const [editing, setEditing] = useState<{
    revision: number;
    firstWindow: string;
    nextWeek: boolean;
    draft?: AvailabilityDraft;
  }>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // A deep link needs to survive late-loading chat. In-page links already
    // have native focus and must not steal it back after the next Tab.
    if (location.hash === "#plan-heading" && heading.current)
      focusDraft(heading.current);
  }, []);
  const { busy } = useApp();
  const { issue, status, clearIssue } = useDraftDestination(
    "plan",
    id,
    !!plan && !fallback,
    (draft) => {
      if (!plan || draft.kind !== "plan" || paused || busy)
        return "I couldn’t verify the current plan.";
      if (
        editing ||
        heading.current?.parentElement?.querySelector(
          'input[type="radio"]:checked',
        )
      )
        return "Finish or cancel your current plan edits before adding a date.";
      const item = plan.windows.find((w) => w.id === draft.date);
      if (
        draft.revision !== plan.revision ||
        !item ||
        !plan.zones.includes(draft.area)
      )
        return "Your plans changed. Review the latest availability first.";
      clearIssue();
      setEditing({
        revision: plan.revision,
        firstWindow: plan.windows[0].id,
        nextWeek: item.week === 2,
        draft,
      });
      if (heading.current) focusDraft(heading.current);
    },
  );
  const returnToPlan = () => {
    setEditing(undefined);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const save: Save = (input, message) => {
    if (!paused) submit(input, message, returnToPlan);
  };
  const choice = plan?.agreed ?? plan?.suggestion;
  return (
    <section className="meeting-plan" aria-labelledby="plan-heading">
      <h2 id="plan-heading" tabIndex={-1} ref={heading}>
        Make a plan
      </h2>
      {issue && !fallback && (
        <p className="note" role="status" tabIndex={-1} ref={status}>
          {issue}
        </p>
      )}
      {fallback ??
        (!plan ? (
          <p role="status">Checking availability…</p>
        ) : editing && !paused ? (
          editing.revision !== plan.revision ||
          editing.firstWindow !== plan.windows[0]?.id ? (
            <div role="status">
              <p>The plan changed. Review the latest options before editing.</p>
              <button type="button" onClick={returnToPlan}>
                Review current plan
              </button>
            </div>
          ) : (
            <Availability
              plan={plan}
              save={save}
              cancel={returnToPlan}
              nextWeek={editing.nextWeek}
              draft={editing.draft}
            />
          )
        ) : (
          <>
            {choice ? (
              <PlanSummary
                readOnly={paused}
                plan={plan}
                choice={choice}
                save={save}
              />
            ) : paused ? (
              <p>Plan changes are paused.</p>
            ) : plan.state === "options" ? (
              <Suggest plan={plan} save={save} />
            ) : plan.state === "no_overlap" ? (
              <p role="status">
                No overlap yet. Try another week or make your own plans together
                in chat.
              </p>
            ) : plan.offered ? (
              <p role="status">
                Your availability is saved. We’ll show shared options when
                you’ve both chosen.
              </p>
            ) : (
              <p>
                Find a public place and time that work for you both. Your other
                times and areas stay private. Or make your own plans in chat.
              </p>
            )}
            {plan.offered && (
              <details>
                <summary>My private availability</summary>
                <p>
                  {plan.offered.zones.map((zone) => areas[zone]).join(", ")}
                </p>
                <ul>
                  {plan.windows
                    .filter((item) => plan.offered?.windows.includes(item.id))
                    .map((item) => (
                      <li key={item.id}>{item.label}</li>
                    ))}
                </ul>
              </details>
            )}
            <div className="actions">
              <button
                type="button"
                disabled={paused || busy}
                onClick={() => {
                  clearIssue();
                  setEditing({
                    revision: plan.revision,
                    firstWindow: plan.windows[0].id,
                    nextWeek: plan.state === "no_overlap",
                  });
                  requestAnimationFrame(() => heading.current?.focus());
                }}
              >
                {plan.agreed
                  ? "Reschedule"
                  : plan.state === "no_overlap"
                    ? "Try another week"
                    : plan.offered
                      ? "Edit availability"
                      : "Choose times and places"}
              </button>
              {plan.offered && !paused && (
                <Confirm
                  label={plan.agreed ? "Cancel plan" : "Remove availability"}
                  title={
                    plan.agreed
                      ? "Cancel this plan?"
                      : "Remove your availability?"
                  }
                  detail="This clears your times and areas, the shared plan or suggestion, and any plan reminders. Your connection stays open."
                  action={() =>
                    save({ action: "cancel" }, "Availability removed")
                  }
                />
              )}
            </div>
          </>
        ))}
    </section>
  );
}

const attendanceChoices: Record<Attendance, string> = {
  yes: "Yes, we met",
  planning: "Still planning",
  rescheduled: "Rescheduled",
  no: "No, we didn’t meet",
  skip: "Prefer not to answer",
};
const againChoices: Record<Again, string> = {
  yes: "Yes",
  no: "No",
  unsure: "Unsure",
  skip: "Prefer not to answer",
};
const secondChoices: Record<SecondAttendance, string> = {
  yes: "Yes, we met again",
  not_yet: "Not yet",
  no: "No, we didn’t meet again",
  skip: "Prefer not to answer",
};
const venues: Record<Quiet, string> = {
  prefer: "Prefer somewhere quiet enough to talk",
  require: "Suggest quiet places only",
};

type PrivateForm = { current: CheckIn; save: Save; cancel: () => void };

function AttendanceForm({ current, save, cancel }: PrivateForm) {
  const [answer, setAnswer] = useState(current.attendance);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!answer) return;
        const met_on = new FormData(e.currentTarget).get("met_on");
        save(
          {
            action: "attendance",
            attendance: answer,
            ...(answer === "yes" && { met_on }),
          },
          "Private answer saved",
        );
      }}
    >
      <fieldset>
        <legend>
          {current.attendance ? "Did you get a chance to meet?" : "Choose one"}
        </legend>
        <div className="meeting-choices">
          {(Object.keys(attendanceChoices) as Attendance[]).map((key) => (
            <label key={key}>
              <input
                type="radio"
                name="attendance"
                checked={answer === key}
                required
                onChange={() => setAnswer(key)}
              />
              {attendanceChoices[key]}
            </label>
          ))}
        </div>
      </fieldset>
      {answer === "yes" && (
        <label>
          When did you meet? (DC date)
          <input
            name="met_on"
            type="date"
            required
            min={current.earliest_date}
            max={current.today}
            defaultValue={current.met_on ?? ""}
          />
        </label>
      )}
      {(current.again || current.second_attendance) && (
        <p className="small">
          Changing the first meeting or its date clears your feedback, second
          date answer and any venue preference saved from this check-in.
        </p>
      )}
      <Next type="submit" disabled={!answer}>
        Save attendance
      </Next>
      {current.attendance && (
        <button type="button" className="text" onClick={cancel}>
          Cancel edit
        </button>
      )}
    </form>
  );
}

function SecondDate({
  current,
  save,
  editing,
  edit,
  cancel,
}: PrivateForm & { editing: boolean; edit: () => void }) {
  const [answer, setAnswer] = useState(current.second_attendance);
  if (!current.met_on) return null;
  const earliest = new Date(Date.parse(current.met_on) + 86400000)
    .toISOString()
    .slice(0, 10);
  const saved = current.second_attendance;
  return (
    <section aria-label="Second date" className="second-date">
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Optional · Only you
      </div>
      <h2 tabIndex={-1} id="second-date-heading">
        Did you meet a second time?
      </h2>
      <p className="small">
        This is separate from wanting to meet again. Your answer stays private
        and won’t change your matches or send a message.
      </p>
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!answer) return;
            const date = new FormData(e.currentTarget).get("second_met_on");
            save(
              {
                action: "second",
                second_attendance: answer,
                ...(answer === "yes" && { second_met_on: date }),
              },
              "Private second date answer saved",
            );
          }}
        >
          <fieldset aria-labelledby="second-date-heading">
            <div className="meeting-choices">
              {(Object.keys(secondChoices) as SecondAttendance[]).map((key) => (
                <label key={key}>
                  <input
                    type="radio"
                    name="second_attendance"
                    checked={answer === key}
                    required
                    onChange={() => setAnswer(key)}
                  />
                  {secondChoices[key]}
                </label>
              ))}
            </div>
          </fieldset>
          {answer === "yes" && (
            <label>
              Second date (DC date)
              <input
                name="second_met_on"
                type="date"
                required
                min={earliest}
                max={current.today}
                defaultValue={current.second_met_on ?? ""}
              />
            </label>
          )}
          <Next type="submit" disabled={!answer}>
            Save second date answer
          </Next>
          <button type="button" className="text" onClick={cancel}>
            Cancel
          </button>
        </form>
      ) : saved ? (
        <>
          <p className="note">
            <strong>{secondChoices[saved]}</strong>
            {current.second_met_on && (
              <>
                {" "}
                ·{" "}
                <time dateTime={current.second_met_on}>
                  {current.second_met_on}
                </time>
              </>
            )}
          </p>
          <div className="actions">
            <button type="button" onClick={edit}>
              Edit second date
            </button>
            <Confirm
              label="Forget second date"
              title="Forget your second date answer?"
              detail="This removes your answer and any second date you entered. Your first meeting and private feedback stay as they are."
              action={() =>
                save({ action: "forget_second" }, "Second date answer removed")
              }
            />
          </div>
        </>
      ) : (
        <button type="button" onClick={edit}>
          Add second date check-in
        </button>
      )}
    </section>
  );
}

function Feedback({
  current,
  save,
  cancel,
  voice,
  grant,
}: PrivateForm & { voice: boolean; grant: () => void }) {
  const [again, setAgain] = useState(current.again);
  const [text, setText] = useState(current.impression ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (again)
          save(
            {
              action: "feedback",
              again,
              ...(text.trim() && { impression: text.trim() }),
            },
            "Private feedback saved",
          );
      }}
    >
      <h2>Would you like to see them again?</h2>
      <p className="small">
        A private yes never sends a message or makes another plan.
      </p>
      <fieldset>
        <legend>Your answer</legend>
        <div className="meeting-choices">
          {(Object.keys(againChoices) as Again[]).map((key) => (
            <label key={key}>
              <input
                type="radio"
                name="again"
                checked={again === key}
                required
                onChange={() => setAgain(key)}
              />
              {againChoices[key]}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        What stood out? (optional)
        <input
          name="impression"
          type="text"
          autoComplete="off"
          maxLength={240}
          value={text}
          placeholder="The place was loud."
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p className="small">
        Use one fictional sentence. Leave out names and sensitive details. Use
        the safety action above to report a concern.
      </p>
      <details>
        <summary>Try a fictional voice sample</summary>
        <SpokenCorrection
          draft={text}
          reflection
          voice={voice}
          grant={grant}
          apply={setText}
        />
      </details>
      {current.quiet && (
        <p className="small">
          Saving new feedback clears a venue preference from this check-in. You
          can review any new suggestion before keeping it.
        </p>
      )}
      <Next type="submit" disabled={!again}>
        Save private feedback
      </Next>
      {current.again && (
        <button type="button" onClick={cancel} className="text">
          Cancel edit
        </button>
      )}
    </form>
  );
}

function VenueChange({ current, save }: Pick<PrivateForm, "current" | "save">) {
  const { quiet, suggestion } = current;
  const pending = suggestion === "pending";
  const [edit, setEdit] = useState(false);
  const [proposed, setProposed] = useState<Quiet>(quiet ?? "prefer");
  const { busy } = useApp();
  if (!pending && !quiet)
    return suggestion === "dismissed" ? (
      <p role="status">Suggestion dismissed. Your preferences are unchanged.</p>
    ) : null;
  function apply() {
    save(
      { action: pending ? "approve" : "revise", quiet: proposed },
      "Venue preference saved",
    );
  }
  return (
    <section className="note">
      <div className="kicker">Private · Date plans</div>
      <h2>
        {pending ? "Would you prefer quieter places?" : "Your venue preference"}
      </h2>
      {edit && (
        <fieldset>
          <legend>How should I choose places?</legend>
          {(Object.keys(venues) as Quiet[]).map((key) => (
            <label key={key}>
              <input
                type="radio"
                name="quiet"
                checked={key === proposed}
                onChange={() => setProposed(key)}
              />
              {venues[key]}
            </label>
          ))}
        </fieldset>
      )}
      {pending || edit ? (
        <>
          <p>
            <strong>Before</strong> ·{" "}
            {quiet ? venues[quiet] : "No preference for quiet"}
          </p>
          <p>
            <strong>After</strong> · {venues[proposed]}
          </p>
        </>
      ) : (
        <p>{venues[proposed]}</p>
      )}
      <p className="small">
        This affects only your venue suggestions. Your partner criteria stay
        unchanged. Your feedback stays private.
      </p>
      {edit ? (
        <>
          <Next onClick={apply}>Confirm venue change</Next>
          <button
            type="button"
            className="text"
            onClick={() => {
              setEdit(false);
              setProposed(quiet ?? "prefer");
            }}
          >
            Cancel edit
          </button>
        </>
      ) : (
        <div className="actions">
          {pending && (
            <button
              className="solid"
              type="button"
              disabled={busy}
              onClick={apply}
            >
              Keep
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setEdit(true)}>
            Edit
          </button>
          {pending && (
            <button
              type="button"
              disabled={busy}
              onClick={() => save({ action: "dismiss" }, "No change made")}
            >
              Dismiss
            </button>
          )}
          {(quiet || pending) && (
            <Confirm
              label="Forget"
              title="Forget this venue suggestion?"
              detail="Remove the suggestion, any saved venue preference and its source sentence. Your other private answers and partner criteria stay the same."
              action={() =>
                save({ action: "forget" }, "Venue preference removed")
              }
            />
          )}
        </div>
      )}
    </section>
  );
}

export function CheckInPage({ id, voice }: { id: string; voice: boolean }) {
  const {
    value: current,
    submit,
    refresh,
    fallback,
  } = useMeeting<CheckIn>(`connections/${id}/outcomes`, false);
  const [allowed, setAllowed] = useState(voice);
  const [editing, setEditing] = useState<
    "attendance" | "feedback" | "second"
  >();
  function showSecond(editing: boolean) {
    setEditing(editing ? "second" : undefined);
    requestAnimationFrame(() => {
      const heading = document.getElementById("second-date-heading");
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: "start" });
    });
  }
  function cancel() {
    setEditing(undefined);
    focusHeading();
  }
  const save: Save = (input, message) => submit(input, message, cancel);
  if (fallback || !current)
    return (
      <>
        <h1 tabIndex={-1}>Your private check-in</h1>
        {fallback ?? <p role="status">Opening check-in…</p>}
        <a href="/help/safety">Safety Center</a>
      </>
    );
  const attendance = current.attendance;
  const canCheckSecond =
    current.met_on !== null && current.met_on < current.today;
  return (
    <>
      <div className="kicker">
        <LockClosedIcon aria-hidden /> Optional · Private
      </div>
      <h1 tabIndex={-1}>
        {attendance ? "Your private check-in" : "Did you get a chance to meet?"}
      </h1>
      <p>
        Only you can see these answers. You can leave without answering. A plan
        doesn’t tell us whether you met.
      </p>
      <ReportConnection id={id} refresh={refresh} />
      {/* Keep an optional, unsaved first impression intact while the member
          answers the independent second date question. */}
      <div
        key={current.again ? current.revision : current.met_on}
        hidden={editing === "second" && canCheckSecond}
      >
        {!attendance || editing === "attendance" ? (
          <AttendanceForm current={current} save={save} cancel={cancel} />
        ) : (
          <>
            <div className="row meeting-receipt">
              <strong>
                <CheckCircledIcon aria-hidden /> {attendanceChoices[attendance]}
              </strong>
              {editing !== "feedback" && (
                <button
                  type="button"
                  className="text"
                  onClick={() => setEditing("attendance")}
                >
                  Edit attendance
                </button>
              )}
            </div>
            {current.met_on && (
              <p className="small">
                Meeting date ·{" "}
                <time dateTime={current.met_on}>{current.met_on}</time>
              </p>
            )}
            {attendance === "yes" ? (
              !current.again || editing === "feedback" ? (
                <Feedback
                  current={current}
                  save={save}
                  cancel={cancel}
                  voice={allowed}
                  grant={() => setAllowed(true)}
                />
              ) : (
                <>
                  <section>
                    <h2>Would you like to see them again?</h2>
                    <p>{againChoices[current.again]}</p>
                    {current.impression && (
                      <p className="source">
                        Your words · “{current.impression}”
                      </p>
                    )}
                    <button
                      type="button"
                      className="text"
                      onClick={() => setEditing("feedback")}
                    >
                      Edit feedback
                    </button>
                  </section>
                  <VenueChange current={current} save={save} />
                </>
              )
            ) : (
              <p>
                You can update this answer later. Nothing changes about who
                you’re looking for.
              </p>
            )}
          </>
        )}
      </div>
      {canCheckSecond && (!editing || editing === "second") && (
        <SecondDate
          key={`${current.revision}-${editing}`}
          current={current}
          editing={editing === "second"}
          edit={() => showSecond(true)}
          cancel={() => showSecond(false)}
          save={(input, message) =>
            submit(input, message, () => showSecond(false))
          }
        />
      )}
      {!editing && attendance === "yes" && current.again && (
        <section>
          <h2>Want a break from introductions?</h2>
          <p>
            You can pause privately and keep an open chat. Your choice won’t
            change anyone else’s account.
          </p>
          <a className="text" href="/home">
            Manage my search
          </a>
        </section>
      )}
      <section>
        <a href="/connection" className="text">
          Current connection
        </a>
        <a href="/help" className="text">
          Help and history
        </a>
        <a href="/home" className="text">
          Home
        </a>
      </section>
    </>
  );
}
