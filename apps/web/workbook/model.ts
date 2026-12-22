export const sheets = {
  roadmap: "Roadmap-Capability Mapping",
  features: "Shero features",
  journeys: "Customer journeys",
  coverage: "Journey coverage",
  order: "Development order",
  rivals: "Rival comparison",
} as const;
export type Tab = keyof typeof sheets;
type Cell = string | number | null;
export interface Sheet {
  name: string;
  headers: string[];
  rows: Cell[][];
  links: Record<string, string>;
  notes: Cell[][];
}
export interface Snapshot {
  saved: number;
  sheets: Sheet[];
}

export interface Row {
  id: string;
  values: Record<string, string>;
  links: Record<string, string>;
}
export const buckets = [
  "Built locally",
  "Partial",
  "Simulated",
  "Not started",
] as const;
export function bucket(s: string) {
  if (s === "Partial locally" || s === "In progress") return "Partial";
  if (s === "Built locally" || s === "Simulated") return s;
  if (
    [
      "Proposed",
      "Pilot plan",
      "Research only",
      "Planned",
      "Future option",
    ].includes(s)
  )
    return "Not started";
  return "Check status";
}
export function counts(rows: Row[]) {
  const totals = {
    "Built locally": 0,
    Partial: 0,
    Simulated: 0,
    "Not started": 0,
    "Check status": 0,
  };
  for (const r of rows) totals[bucket(r.values.Status)]++;
  return totals;
}
export const percent = (value: number) =>
  `${(value * 100).toFixed(1).replace(/\.0$/, "")}%`;
function summary(rows: Row[]) {
  const t = counts(rows),
    built = t["Built locally"];
  return {
    Total: String(rows.length),
    Built: String(built),
    Partial: String(t.Partial),
    Simulated: String(t.Simulated),
    "Not started": String(t["Not started"]),
    Progress: t["Check status"]
      ? "Check"
      : String(rows.length ? built / rows.length : 0),
  };
}

export const isAuditTime = (key: string) =>
  key === "Added at (UTC)" || key === "Approved at (UTC)";

function entries(source: Sheet) {
  return source.rows.map((cells, index): Row => {
    const values: Record<string, string> = Object.create(null);
    const links: Record<string, string> = Object.create(null);
    source.headers.forEach((key, i) => {
      const value = cells[i];
      // The publisher stores UTC timestamps as Excel days. Unix epoch is day 25569.
      if (
        isAuditTime(key) &&
        typeof value === "number" &&
        value >= 1 &&
        value < 2_958_466
      ) {
        values[key] = new Date(
          Math.round((value - 25569) * 86_400_000),
        ).toISOString();
      } else {
        values[key] = String(value ?? "");
      }
      const url = source.links[`${index}:${i}`];
      if (url) links[key] = url;
    });
    return { id: "", values, links };
  });
}
function lookup(rows: Row[], field: string) {
  return new Map(rows.map((r) => [r.values[field], r]));
}
function group(rows: Row[], field: string) {
  const map = new Map<string, Row[]>();
  for (const r of rows) {
    const key = r.values[field];
    if (!map.has(key)) map.set(key, []);
    map.get(key)?.push(r);
  }
  return (id: string) => map.get(id) ?? [];
}
function compare(rows: Row[], field: string) {
  const values = rows.map((r) => r.values[field]);
  if (!values.length) return "Unknown";
  if (values.every((v) => v === "Yes")) return "Yes";
  if (values.every((v) => v === "No")) return "No";
  return values.some((v) => v === "Yes" || v === "Partial")
    ? "Partial"
    : "Unknown";
}

// Excel writers can drop or retain obsolete formula caches. Derive the workbook's
// lookups and progress from the saved input cells, never from a row position.
export function model(snapshot: Snapshot) {
  const source = Object.fromEntries(
    Object.entries(sheets).map(([key, name]) => {
      const sheet = snapshot.sheets.find((s) => s.name === name);
      if (!sheet?.rows.length) throw Error(`Waiting for ${name}`);
      return [key, sheet];
    }),
  ) as Record<Tab, Sheet>;
  const data = Object.fromEntries(
    Object.entries(source).map(([id, sheet]) => [id, entries(sheet)]),
  ) as Record<Tab, Row[]>;
  const { features, journeys, coverage, order, roadmap, rivals } = data;
  const dev = lookup(order, "Roadmap ID"),
    goals = lookup(journeys, "Journey ID");
  const caps = lookup(features, "Capability ID"),
    byName = lookup(features, "Capability");
  const comparison = lookup(rivals, "Capability"),
    byRoadmap = group(features, "Roadmap ID");
  const byGoal = group(features, "Primary journey");
  let incomplete = false;
  for (const f of features) {
    const v = f.values;
    f.id = v["Capability ID"];
    const decision = dev.get(v["Roadmap ID"]),
      evidence = comparison.get(v.Capability);
    if (!decision || !goals.has(v["Primary journey"]) || !evidence)
      incomplete = true;
    v["Dev. rank"] = decision?.values["Dev. rank"] || "Pending";
    for (const k of ["Known", "Overtone"])
      v[k] = evidence?.values[k] || "Unknown";
  }
  for (const r of rivals)
    r.id = byName.get(r.values.Capability)?.id || r.values.Capability;
  for (const d of order) {
    d.id = d.values["Roadmap ID"];
    for (const k of ["Known", "Overtone"])
      d.values[k] = compare(byRoadmap(d.id), k);
  }
  for (const link of coverage) {
    const v = link.values,
      f = caps.get(v["Capability ID"])?.values;
    if (!f) {
      incomplete = true;
      continue;
    }
    const primary = v.Role === "Primary";
    if (primary) {
      v["Journey ID"] = f["Primary journey"];
      v["What it does in this journey"] = f["What it means"];
    }
    link.id = `${v["Journey ID"]}.${v["Capability ID"]}`;
    if (!goals.has(v["Journey ID"])) incomplete = true;
    Object.assign(v, {
      "Member goal": goals.get(v["Journey ID"])?.values["Member goal"] ?? "",
      Capability: f.Capability,
      Status: f.Status,
      Rank: f["Dev. rank"],
      "Roadmap ID": f["Roadmap ID"],
      "Roadmap item": dev.get(f["Roadmap ID"])?.values["Roadmap feature"] ?? "",
    });
  }
  const usage = group(coverage, "Journey ID"),
    roles = group(coverage, "Capability ID");
  const linked = group(coverage, "Roadmap ID");
  const primary = coverage.filter((r) => r.values.Role === "Primary");
  if (
    new Set(primary.map((r) => r.values["Capability ID"])).size !==
      features.length ||
    primary.length !== features.length ||
    order.length !== roadmap.length
  )
    incomplete = true;
  for (const j of journeys) {
    j.id = j.values["Journey ID"];
    Object.assign(j.values, summary(byGoal(j.id)), {
      Supporting: String(
        usage(j.id).filter((l) => l.values.Role === "Supporting").length,
      ),
    });
  }
  for (const r of roadmap) {
    r.id = r.values["Roadmap ID"];
    const d = dev.get(r.id)?.values,
      rows = byRoadmap(r.id);
    // An approved roadmap item can precede its first capability.
    if (!d) incomplete = true;
    Object.assign(r.values, summary(rows), {
      Rank: d?.["Dev. rank"] || "Pending",
      "Roadmap item": d?.["Roadmap feature"] ?? "",
      "Review status": d?.["Current status"] ?? "",
      "Linked capabilities": rows.map((x) => x.values.Capability).join("  •  "),
    });
  }
  for (const tab of Object.values(data)) {
    if (
      tab.some((r) => !r.id) ||
      new Set(tab.map((r) => r.id)).size !== tab.length
    )
      incomplete = true;
  }
  const verified = source.order.headers.find((h) =>
    /^Verified through/i.test(h),
  );
  return {
    saved: snapshot.saved,
    source,
    data,
    verified,
    totals: counts(features),
    incomplete,
    byRoadmap,
    usage,
    roles,
    linked,
    dev,
    goals,
    caps,
    comparison,
    byName,
  };
}
export type Book = ReturnType<typeof model>;
