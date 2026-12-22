import {
  ArrowRightIcon,
  CheckCircledIcon,
  CircleIcon,
} from "@radix-ui/react-icons";

export const developerColumn = "Developer status";
const stages = [
  "Pending",
  "Retrying",
  "Queued",
  "Received",
  "Acknowledged",
  "Evaluated",
  "Ranked",
] as const;

export type DeveloperProgress = {
  developerStatus: (typeof stages)[number] | null;
  developerQueuedAt: number | null;
  developerReceivedAt: number | null;
  developerAcknowledgedAt: number | null;
  developerEvaluatedAt: number | null;
  developerRankedAt: number | null;
  developerRank: string | null;
  developerEvaluation: string | null;
};

export function developerOrder(item?: DeveloperProgress) {
  return item?.developerStatus ? stages.indexOf(item.developerStatus) + 1 : 0;
}

function timestamps(item: DeveloperProgress) {
  return {
    Queued: item.developerQueuedAt,
    Received: item.developerReceivedAt,
    Acknowledged: item.developerAcknowledgedAt,
    Evaluated: item.developerEvaluatedAt,
    Ranked: item.developerRankedAt,
  };
}

const localDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
const localTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const exactTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "long",
});
function DeveloperTime({ when }: { when: number }) {
  const exact = exactTime.format(when);
  return (
    <time dateTime={new Date(when).toISOString()} title={exact}>
      <span aria-hidden>
        {localDate.format(when)} · {localTime.format(when)}
      </span>
      <span className="developer-time-precise">{exact}</span>
    </time>
  );
}

export function DeveloperLink({
  item,
  href,
}: {
  item: DeveloperProgress;
  href: string;
}) {
  const status = item.developerStatus;
  if (!status) return null;
  const when =
    status === "Pending" || status === "Retrying"
      ? null
      : timestamps(item)[status];
  return (
    <a className="developer-link" href={href} data-status={status}>
      <strong>
        {status} <ArrowRightIcon aria-hidden />
      </strong>
      {when != null && <DeveloperTime when={when} />}
    </a>
  );
}

export function DeveloperTimeline({ item }: { item: DeveloperProgress }) {
  const status = item.developerStatus;
  const { Queued, ...events } = timestamps(item);
  return (
    <section className="developer-timeline" aria-label={developerColumn}>
      <div className="developer-heading">
        <b>{developerColumn}</b>
        <span role="status" data-status={status}>
          {status ?? "Awaiting update"}
        </span>
      </div>
      <div className="developer-queue">
        {Queued != null ? (
          <>
            Queued <DeveloperTime when={Queued} />
          </>
        ) : status === "Retrying" ? (
          "Retrying notification"
        ) : status === "Pending" ? (
          "Waiting to send"
        ) : (
          "No queue receipt"
        )}
      </div>
      <ol>
        {Object.entries(events).map(([name, when]) => {
          const Icon = when != null ? CheckCircledIcon : CircleIcon;
          return (
            <li key={name} data-recorded={when != null}>
              <Icon aria-hidden />
              {name}
              {when != null ? (
                <DeveloperTime when={when} />
              ) : (
                <span>Pending</span>
              )}
            </li>
          );
        })}
      </ol>
      <small>Times shown in {localTime.resolvedOptions().timeZone}</small>
      {item.developerRankedAt != null && item.developerRank && (
        <p className="developer-rank">
          <b>Priority when ranked</b> {item.developerRank}
        </p>
      )}
      {item.developerEvaluatedAt != null && item.developerEvaluation && (
        <details>
          <summary>Developer evaluation</summary>
          <p>{item.developerEvaluation}</p>
        </details>
      )}
    </section>
  );
}
