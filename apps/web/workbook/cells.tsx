import {
  ArrowTopRightIcon,
  CheckCircledIcon,
  MinusCircledIcon,
  ClockIcon,
  ShadowIcon,
} from "@radix-ui/react-icons";
import { bucket, isAuditTime, percent, type Row, type Tab } from "./model";

export const titleColumn: Record<Tab, string> = {
  roadmap: "Roadmap item",
  features: "Capability",
  coverage: "Capability",
  journeys: "Member goal",
  rivals: "Capability",
  order: "Roadmap feature",
};
const statusFields = ["Review status", "Current status", "Status"];
const docs = [
  "Shero_Product_Roadmap.md",
  "Shero_Technical_Blueprint.md",
  "Shero_Critique_and_Revised_Execution_Plan.md",
];
export function Status({ text }: { text: string }) {
  const type = bucket(text);
  const [tone, Icon] =
    type === "Built locally"
      ? ["done", CheckCircledIcon]
      : type === "Partial"
        ? ["part", ShadowIcon]
        : type === "Simulated"
          ? ["sim", ClockIcon]
          : ["todo", MinusCircledIcon];
  return (
    <span className={`badge ${tone}`}>
      <Icon aria-hidden />
      {text || "Unspecified"}
    </span>
  );
}
export function AuditTime({ value }: { value: string }) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return <>{value}</>;
  return (
    <time dateTime={date.toISOString()}>
      {date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      })}{" "}
      UTC
    </time>
  );
}

export function Cell({ name, row }: { name: string; row: Row }) {
  const v = name === "Built / total" ? row.values.Built : row.values[name];
  if (!v) return <span className="muted">—</span>;
  if (isAuditTime(name)) return <AuditTime value={v} />;
  if (statusFields.includes(name)) return <Status text={v} />;
  if (["Known", "Overtone"].includes(name))
    return (
      <span
        className={`rating ${v === "Yes" ? "done" : v === "Partial" ? "part" : "todo"}`}
      >
        {v}
      </span>
    );
  if (name === "Progress" && Number.isFinite(Number(v)))
    return (
      <span className="progress">
        <progress
          aria-label={`${row.id} built locally`}
          value={Number(v)}
          max={1}
        />
        <b>{percent(Number(v))}</b>
      </span>
    );
  if (name === "Built / total")
    return (
      <span className="counts">
        <b>{row.values.Built}</b> / {row.values.Total}
      </span>
    );
  if (name.endsWith(" ID")) return <span className="id">{v}</span>;
  const raw = row.links[name];
  if (raw) {
    const href = docs.includes(raw.split("#")[0])
      ? `https://github.com/caglarsubas/shero/blob/main/resources/docs/${raw}`
      : raw;
    if (/^https?:\/\//i.test(href))
      return (
        <a className="source" href={href} target="_blank" rel="noreferrer">
          {v} <ArrowTopRightIcon aria-hidden />
        </a>
      );
    return (
      <span>
        {v} <small className="muted">{raw}</small>
      </span>
    );
  }
  return <>{v}</>;
}
