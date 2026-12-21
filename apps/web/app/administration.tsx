"use client";

import { useEffect, useState } from "react";
import {
  CalendarIcon,
  ChevronRightIcon,
  CounterClockwiseClockIcon,
  LockClosedIcon,
  MixerHorizontalIcon,
} from "@radix-ui/react-icons";
import type {
  Administration,
  AdminCommand,
  ServiceSettings,
  StaffActor,
} from "../../../packages/contracts/administration";
import { LocalTime, useCurrent } from "./introductions";
import { Modal, Next, useApp } from "./shared";

const names: Record<StaffActor, string> = {
  reviewer: "Reviewer 1",
  reviewer2: "Reviewer 2",
  safety: "Primary responder",
  backup: "Backup responder",
};
const panels = [
  ["settings", "Batch settings", MixerHorizontalIcon],
  ["shift", "Responder shifts", CalendarIcon],
  ["access", "Staff access", LockClosedIcon],
  ["history", "Change history", CounterClockwiseClockIcon],
] as const;
type Panel = (typeof panels)[number][0];
type Save = (command: AdminCommand, message: string) => void;
type Editor = { value: Administration; save: Save };
const hour = (n: number) => `${String(n).padStart(2, "0")}:00`;
const times = Array.from({ length: 24 }, (_, i) => i);
const duration = (n: number) => (n === 1 ? "1 hour" : `${n} hours`);
const pairs = (limit: number) => (limit === 1 ? "1 pair" : `${limit} pairs`);
function windowLabel({ opens, closes, releases }: ServiceSettings) {
  if (!releases) return "Releases off";
  return opens === 0 && closes === 24
    ? "All day"
    : `${hour(opens)}–${hour(closes)} DC`;
}

function Choice<T extends string | number>({
  label,
  items,
  value,
  describe,
  select,
}: {
  label: string;
  items: readonly T[];
  value: T;
  describe: (item: T) => string;
  select: (item: T) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(e) => select(items[e.target.selectedIndex])}
      >
        {items.map((item) => (
          <option key={item} value={item}>
            {describe(item)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Batch({ value, save }: Editor) {
  const [draft, setDraft] = useState(value.settings);
  const update = (patch: Partial<ServiceSettings>) =>
    setDraft({ ...draft, ...patch });
  const remaining = Math.max(0, draft.batch_limit - value.released);
  const changed = (Object.keys(draft) as (keyof ServiceSettings)[]).some(
    (k) => draft[k] !== value.settings[k],
  );
  const reviewer = value.staff.find((s) => s.actor === draft.reviewer);
  return (
    <>
      <div className="admin-fields">
        <Choice
          label="Pair limit"
          items={[1, 2, 3, 4, 5]}
          value={draft.batch_limit}
          describe={pairs}
          select={(batch_limit) => update({ batch_limit })}
        />
        <Choice
          label="Reviewer"
          items={["reviewer", "reviewer2"] as const}
          value={draft.reviewer}
          describe={(actor) => names[actor]}
          select={(reviewer) => update({ reviewer })}
        />
        <Choice
          label="Opens in DC"
          items={times}
          value={draft.opens}
          describe={hour}
          select={(opens) => update({ opens })}
        />
        <Choice
          label="Closes in DC"
          items={times.map((n) => n + 1)}
          value={draft.closes}
          describe={hour}
          select={(closes) => update({ closes })}
        />
      </div>
      <label>
        <input
          type="checkbox"
          checked={draft.releases}
          onChange={(e) => update({ releases: e.target.checked })}
        />
        Allow releases during these hours
      </label>
      <div className="admin-impact small" role="status">
        {draft.opens >= draft.closes ? (
          "Choose a closing time after opening."
        ) : (
          <>
            <strong>
              {value.released} released · {remaining}{" "}
              {remaining === 1 ? "place" : "places"} left
            </strong>
            {draft.batch_limit < value.released &&
              "Lowering this limit won’t cancel existing releases. "}
            {draft.reviewer !== value.settings.reviewer &&
              `Only ${names[draft.reviewer]} will see this batch. `}
            {!reviewer?.active && "The selected reviewer needs active access. "}
            {draft.releases
              ? "Outside DC hours, admissions, offers and outgoing messages pause."
              : "Admissions, offers and outgoing messages will pause immediately."}
          </>
        )}
      </div>
      <Next
        disabled={
          draft.opens >= draft.closes ||
          !changed ||
          (!reviewer?.active && draft.reviewer !== value.settings.reviewer)
        }
        onClick={() =>
          save(
            { action: "settings", ...draft, expected_revision: value.revision },
            "Batch settings saved",
          )
        }
      >
        Save settings
      </Next>
    </>
  );
}

function Staff({ value, save, shift }: Editor & { shift: boolean }) {
  const [actor, setActor] = useState<StaffActor>(shift ? "safety" : "reviewer");
  const [delay, setDelay] = useState(0);
  const [hours, setHours] = useState<0 | 1 | 8 | 24 | 168>(8);
  const staff = value.staff.find((s) => s.actor === actor);
  const at = (offset: number) =>
    new Date(Date.parse(value.now) + offset * 3600000).toISOString();
  const covered =
    staff?.active &&
    Date.parse(staff.expires_at) >= Date.parse(at(delay + hours));
  return (
    <>
      <Choice
        label={shift ? "Responder" : "Staff member"}
        items={
          shift
            ? (["safety", "backup"] as const)
            : (["reviewer", "reviewer2", "safety", "backup"] as const)
        }
        value={actor}
        describe={(item) => names[item]}
        select={setActor}
      />
      {staff && (
        <p className="small">
          {staff.active ? (
            <>
              Access until <LocalTime instant={staff.expires_at} />.
            </>
          ) : (
            "Access inactive."
          )}{" "}
          {shift ? (
            <>
              {staff.on_duty ? "On duty." : "Off duty."}{" "}
              {staff.starts_at && staff.ends_at && (
                <>
                  Current schedule · <LocalTime instant={staff.starts_at} /> to{" "}
                  <LocalTime instant={staff.ends_at} />.
                </>
              )}
            </>
          ) : staff.last_access ? (
            <>
              Last access · <LocalTime instant={staff.last_access} />.
            </>
          ) : (
            "No access recorded."
          )}
        </p>
      )}
      {shift ? (
        <>
          <div className="admin-fields">
            <Choice
              label="Shift starts"
              items={[0, 1, 4, 8, 12, 24]}
              value={delay}
              describe={(n) => (n ? `In ${duration(n)}` : "Now")}
              select={setDelay}
            />
            <Choice
              label="Duration"
              items={[1, 8, 24] as const}
              value={hours}
              describe={duration}
              select={setHours}
            />
          </div>
          <div className="admin-impact small" role="status">
            <strong>
              Shift ends <LocalTime instant={at(delay + hours)} />
            </strong>
            {covered
              ? "Replaces this responder’s shift. Any gap in coverage stops service until an explicit restart."
              : "Choose a shift within the responder’s access period or update staff access first."}
          </div>
          <Next
            disabled={!covered}
            onClick={() => {
              if (actor === "safety" || actor === "backup")
                save(
                  {
                    action: "shift",
                    actor,
                    starts_at: at(delay),
                    ends_at: at(delay + hours),
                    expected_revision: value.revision,
                  },
                  "Shift saved",
                );
            }}
          >
            Save shift
          </Next>
        </>
      ) : (
        <>
          <Choice
            label="Access duration"
            items={[1, 8, 24, 168, 0] as const}
            value={hours}
            describe={(n) =>
              n === 168 ? "7 days" : n ? duration(n) : "Revoke now"
            }
            select={setHours}
          />
          <div className="admin-impact small" role="status">
            <strong>
              {hours ? (
                <>
                  New expiry · <LocalTime instant={at(hours)} />
                </>
              ) : (
                "Remove access immediately"
              )}
            </strong>
            Existing sessions end immediately.{" "}
            {actor === "safety" || actor === "backup"
              ? "A gap in coverage pauses service. Case deadlines stay the same."
              : "Only the assigned reviewer with current access can open the batch."}
          </div>
          <Next
            disabled={!hours && !staff?.active}
            onClick={() =>
              save(
                {
                  action: "access",
                  actor,
                  hours,
                  expected_revision: value.revision,
                },
                "Staff access updated",
              )
            }
          >
            {hours ? "Save access" : "Revoke access"}
          </Next>
        </>
      )}
    </>
  );
}

function History({ value, save }: Editor) {
  const [selected, setSelected] = useState<number>();
  return (
    <ol className="admin-log">
      {value.history.map((entry) => {
        const { version, action, settings } = entry;
        const restore = ["settings", "rollback", "initial"].includes(action);
        return (
          <li key={version}>
            <div className="kicker">
              Version {version} · {entry.changed_by}
            </div>
            {entry.at && (
              <p className="small">
                <LocalTime instant={entry.at} />
              </p>
            )}
            {entry.actor && <strong>{names[entry.actor]} · </strong>}
            {action === "shift"
              ? entry.detail.split(" – ").map((instant, index) => (
                  <span key={instant}>
                    {index === 1 && " to "}
                    <LocalTime instant={instant} />
                  </span>
                ))
              : action === "settings"
                ? "Batch settings updated"
                : entry.detail}
            {restore && (
              <p className="small">
                {pairs(settings.batch_limit)} · {windowLabel(settings)} ·{" "}
                {names[settings.reviewer]}
              </p>
            )}
            {restore &&
              version !== value.revision &&
              (selected === version ? (
                <>
                  <p className="admin-impact small" role="status">
                    Restore the limit, DC hours and release setting from version{" "}
                    {version}. Reviewer, access, shifts and any incident stop
                    stay unchanged.
                  </p>
                  <Next
                    onClick={() =>
                      save(
                        {
                          action: "rollback",
                          version,
                          expected_revision: value.revision,
                        },
                        "Settings restored",
                      )
                    }
                  >
                    Confirm rollback
                  </Next>
                </>
              ) : (
                <button
                  type="button"
                  className="text"
                  onClick={() => setSelected(version)}
                >
                  Restore version {version}
                </button>
              ))}
          </li>
        );
      })}
    </ol>
  );
}

export function AdministrationPanel({
  refreshService,
}: {
  refreshService: () => void;
}) {
  const { busy, run, write } = useApp();
  const { value, change, refresh, fallback } =
    useCurrent<Administration | null>(null, "operations/admin");
  const [editor, setEditor] = useState<{
    panel: Panel;
    title: string;
    revision: number;
  }>();
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const close = () => setEditor(undefined);
  function save(command: AdminCommand, message: string) {
    close();
    run(async () => {
      try {
        await change(() => write<Administration>("operations/admin", command));
      } finally {
        refreshService();
      }
    }, message);
  }
  if (fallback) return fallback;
  if (!value) return <p role="status">Checking batch settings…</p>;
  const { settings, staff } = value;
  const summary = {
    settings: `${pairs(settings.batch_limit)} · ${names[settings.reviewer]} · ${windowLabel(settings)}${value.assigned ? "" : " · Needs assignment"}`,
    shift: `${staff.filter((s) => s.on_duty).length} of 2 on duty`,
    access: `${staff.filter((s) => s.active).length} of 4 active`,
    history: `Version ${value.revision}`,
  };
  return (
    <div className="admin-panel">
      {panels.map(([panel, label, Icon]) => (
        <button
          type="button"
          key={panel}
          disabled={busy}
          aria-haspopup="dialog"
          aria-labelledby={`admin-${panel}`}
          aria-describedby={`admin-current-${panel}`}
          onClick={() =>
            setEditor({ panel, title: label, revision: value.revision })
          }
        >
          <Icon aria-hidden />
          <span>
            <span id={`admin-${panel}`}>{label}</span>
            <span id={`admin-current-${panel}`} className="small">
              {summary[panel]}
            </span>
          </span>
          <ChevronRightIcon aria-hidden />
        </button>
      ))}
      {editor && (
        <Modal title={editor.title} close={close}>
          {value.revision !== editor.revision ? (
            <p role="alert">
              Settings changed in another session. Close and reopen to review
              the latest version.
            </p>
          ) : editor.panel === "settings" ? (
            <Batch value={value} save={save} />
          ) : editor.panel === "history" ? (
            <History value={value} save={save} />
          ) : (
            <Staff value={value} save={save} shift={editor.panel === "shift"} />
          )}
          <button type="button" className="text" onClick={close}>
            {editor.panel === "history" ? "Done" : "Cancel"}
          </button>
        </Modal>
      )}
    </div>
  );
}
