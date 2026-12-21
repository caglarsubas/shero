"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRightIcon,
  CheckCircledIcon,
  EyeClosedIcon,
  FileTextIcon,
  DownloadIcon,
  CounterClockwiseClockIcon,
  LockClosedIcon,
} from "@radix-ui/react-icons";
import type { Visibility } from "../../../packages/contracts/privacy-visibility";
import { Issue, Modal, Next, useApp } from "./shared";
import { LocalTime, useCurrent } from "./introductions";
import { Portrait } from "./setup";
import { MyRequests } from "./privacy-requests";
import { PersonalCopy } from "./privacy-export";
import "./privacy.css";

type Preview = Visibility["pending"][number];
type Screen = "main" | "switch" | "audience" | "history" | "requests" | "copy";
const titles: Record<Screen, string> = {
  main: "Privacy controls",
  switch: "Who can see me?",
  audience: "Before you share",
  history: "Disclosure history",
  requests: "Privacy requests",
  copy: "Download my data",
};

export function PrivacyButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="access-entry"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <LockClosedIcon aria-hidden />
        Privacy controls
        <ArrowRightIcon aria-hidden />
      </button>
      {open && <Privacy close={() => setOpen(false)} />}
    </>
  );
}
function Choice({
  icon,
  label,
  go,
}: {
  icon: ReactNode;
  label: string;
  go: () => void;
}) {
  return (
    <button type="button" onClick={go} className="privacy-link">
      {icon}
      <span>{label}</span>
      <ArrowRightIcon aria-hidden />
    </button>
  );
}
function History({ history }: { history: Visibility["history"] }) {
  return (
    <>
      <p>
        These receipts show what Shero delivered for introductions since
        tracking began. We can’t tell who read or kept a copy.
      </p>
      {!history.length ? (
        <p className="privacy-note">No deliveries recorded yet.</p>
      ) : (
        <ul className="privacy-list">
          {history.map((item) => (
            <li key={item.receipt}>
              <strong>
                {item.audience === "reviewer"
                  ? "Review team · Pair review"
                  : "One member · Introduction"}
              </strong>
              <span className="small">
                <LocalTime instant={item.delivered_at} />
              </span>
              <p>
                {[
                  ...item.items,
                  ...(item.photos
                    ? [
                        item.photos +
                          " " +
                          (item.photos === 1 ? "photo" : "photos"),
                      ]
                    : []),
                ].join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="small">
        A permission alone doesn’t count as delivery. You can stop future
        sharing. Earlier copies may remain with the recipient.
      </p>
    </>
  );
}

function Privacy({ close }: { close: () => void }) {
  const [screen, set] = useState<Screen>("main");
  const [version, setVersion] = useState(0);
  const [selected, select] = useState<Preview>();
  const [alert, warn] = useState("");
  const [notice, announce] = useState("");
  const { busy, run, write } = useApp();
  const { value, refresh, change, fallback } = useCurrent<Visibility | null>(
    null,
    "me/privacy/visibility",
  );
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each step or async result needs its own focus reset.
  useEffect(() => {
    const dialog = box.current?.closest("dialog");
    dialog?.scrollTo(0, 0);
    const heading = dialog?.querySelector("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [screen, notice, alert]);
  const go = (next: Screen, item?: Preview) => {
    setVersion(value?.version ?? 0);
    select(item);
    warn("");
    announce("");
    set(next);
  };
  const stale =
    (screen === "switch" || screen === "audience") &&
    (value?.version !== version ||
      (screen === "audience" &&
        !value?.pending.some(
          (x) =>
            x.id === selected?.id &&
            x.preview === selected?.preview &&
            x.approved === selected.approved,
        )));
  function save(path: string, body: object, success: string) {
    run(async () => {
      try {
        await change(() => write<Visibility>(path, { ...body, version }));
        go("main");
        announce(success);
      } catch (issue) {
        warn(
          issue instanceof Issue && issue.status === 409
            ? "Your choices changed. Review the latest details."
            : "We couldn’t confirm the change. Check the latest status before trying again.",
        );
      }
    });
  }
  function view(data: Visibility) {
    const { incognito, pending, history } = data;
    switch (screen) {
      case "history":
        return <History history={history} />;
      case "requests":
        return <MyRequests download={() => go("copy")} />;
      case "copy":
        return <PersonalCopy />;
      case "switch":
        return (
          <>
            <div className="kicker">Visibility preview</div>
            <h3>
              {incognito
                ? "Return to standard visibility?"
                : "Turn on incognito?"}
            </h3>
            <p>
              {incognito
                ? "The review team can see your approved card again. Eligible introductions can receive it after the usual checks, without a separate audience approval."
                : "Shero will hide your card from new reviewers and members until you approve each introduction. Open offers will close."}
            </p>
            <p className="privacy-note">
              Existing chats stay open. Your sharing choices stay the same.
              Anyone who already received a card may have kept a copy.
            </p>
            <Next
              onClick={() =>
                save(
                  "me/privacy/visibility",
                  { incognito: !incognito },
                  incognito
                    ? "Standard visibility restored."
                    : "Incognito is on.",
                )
              }
            >
              {incognito ? "Use standard visibility" : "Turn on incognito"}
            </Next>
          </>
        );
      case "audience":
        return (
          selected && (
            <>
              <div className="kicker">
                Introduction {selected.id.slice(0, 6)}
              </div>
              <h3>One potential match and the review team</h3>
              <p className="small">You’ll decide separately whether to meet.</p>
              <div className="privacy-card">
                <div className="privacy-photos">
                  {selected.photos.map((photo) => (
                    <figure key={photo}>
                      <Portrait fixture={photo} />
                      <figcaption>{photo}</figcaption>
                    </figure>
                  ))}
                </div>
                <div>
                  {selected.wording.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              </div>
              {selected.conditional.length > 0 && (
                <>
                  <h4>Possible context if both allow it</h4>
                  <ul>
                    {selected.conditional.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </>
              )}
              <p className="small">
                Review by <LocalTime instant={selected.expires_at} />. Earlier
                copies can’t be recalled.
              </p>
              <Next
                onClick={() =>
                  save(
                    "me/privacy/approve",
                    {
                      id: selected.id,
                      preview: selected.preview,
                      approved: !selected.approved,
                    },
                    selected.approved
                      ? "Approval withdrawn."
                      : "One audience approved.",
                  )
                }
              >
                {selected.approved
                  ? "Withdraw approval"
                  : "Approve this audience"}
              </Next>
            </>
          )
        );
      default:
        return (
          <>
            {notice && (
              <p className="privacy-saved" role="status">
                <CheckCircledIcon aria-hidden />
                {notice}
              </p>
            )}
            <div className="privacy-note">
              <div className="kicker">
                <EyeClosedIcon aria-hidden /> Introduction visibility
              </div>
              <h3>{incognito ? "Incognito" : "Standard"}</h3>
              <p>
                {incognito
                  ? "Your card stays hidden until you approve an audience."
                  : "The review team and eligible introductions can receive the details you allow."}
              </p>
              <button type="button" onClick={() => go("switch")}>
                Change visibility
              </button>
            </div>
            {incognito &&
              pending.map((item) => (
                <div className="privacy-pending" key={item.id}>
                  <span className="small">
                    Introduction {item.id.slice(0, 6)} ·{" "}
                    {item.approved ? "Approved" : "On hold"}
                  </span>
                  <button type="button" onClick={() => go("audience", item)}>
                    {item.approved ? "Review approval" : "Preview audience"}
                  </button>
                </div>
              ))}
            <Choice
              icon={<CounterClockwiseClockIcon aria-hidden />}
              label="Disclosure history"
              go={() => go("history")}
            />
            <Choice
              icon={<DownloadIcon aria-hidden />}
              label="Download my data"
              go={() => go("copy")}
            />
            <Choice
              icon={<FileTextIcon aria-hidden />}
              label="Privacy requests"
              go={() => go("requests")}
            />
          </>
        );
    }
  }
  return (
    <Modal title={titles[screen]} close={close}>
      <div className="privacy" ref={box}>
        {fallback ??
          (alert || stale ? (
            <p role="alert">
              {alert ||
                "This preview has changed. Check your latest choices before continuing."}
            </p>
          ) : value ? (
            view(value)
          ) : (
            <p role="status">Checking your choices…</p>
          ))}
        {(alert || stale || screen !== "main") && (
          <button
            type="button"
            className="text"
            disabled={busy}
            onClick={() => {
              go("main");
              void refresh();
            }}
          >
            {alert || stale
              ? "Check latest status"
              : screen === "switch" || screen === "audience"
                ? "Cancel"
                : "Back to privacy"}
          </button>
        )}
      </div>
    </Modal>
  );
}
