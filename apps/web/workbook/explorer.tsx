import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretSortIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  Cross2Icon,
  MagnifyingGlassIcon,
  RowsIcon,
  TableIcon,
} from "@radix-ui/react-icons";
import { useState } from "react";
import { Cell, titleColumn } from "./cells";
import { developerColumn, developerOrder } from "./developer";
import { type Book, type Row, sheets, type Tab } from "./model";
import { AddRow, canAddRow, DeveloperCell, useDeveloperLookup } from "./team";

const views: Record<
  Tab,
  { columns: string[]; filters: string[]; noun: string }
> = {
  roadmap: {
    columns: [
      "Rank",
      "Roadmap ID",
      "Roadmap item",
      "Review status",
      developerColumn,
      "Built / total",
      "Progress",
    ],
    filters: ["Review status", "Feature group", "Journey ID"],
    noun: "roadmap items",
  },
  order: {
    columns: [
      "Dev. rank",
      "Roadmap ID",
      "Roadmap feature",
      "Current status",
      developerColumn,
      "Known",
      "Overtone",
    ],
    filters: ["Current status", "Feature group", "Roadmap ID"],
    noun: "items",
  },
  features: {
    columns: [
      "Capability ID",
      "Capability",
      "Status",
      developerColumn,
      "Roadmap ID",
      "Primary journey",
      "Known",
      "Overtone",
    ],
    filters: ["Status", "Feature group", "Roadmap ID", "Primary journey"],
    noun: "capabilities",
  },
  journeys: {
    columns: [
      "Journey ID",
      "Member goal",
      developerColumn,
      "Main steps",
      "Built / total",
      "Progress",
      "Supporting",
    ],
    filters: ["Journey ID"],
    noun: "journeys",
  },
  coverage: {
    columns: [
      "Journey ID",
      "Member goal",
      "Role",
      "Capability ID",
      "Capability",
      "Status",
      "Roadmap ID",
    ],
    filters: ["Journey ID", "Role", "Roadmap ID", "Status"],
    noun: "links",
  },
  rivals: {
    columns: [
      "Capability",
      "Known",
      "Overtone",
      "Known evidence",
      "Overtone evidence",
    ],
    filters: ["Known", "Overtone", "New findings"],
    noun: "comparisons",
  },
};

const labels: Record<string, string> = {
  "Review status": "statuses",
  "Current status": "statuses",
  Status: "statuses",
  "Journey ID": "journeys",
  "Primary journey": "journeys",
  "Feature group": "groups",
  "Roadmap ID": "roadmap items",
  Role: "roles",
  "New findings": "findings",
};
const short: Record<string, string> = {
  "Dev. rank": "Rank",
  "Built / total": "Built / total",
  "Primary journey": "Journey",
  "Capability ID": "ID",
  "Journey ID": "Journey",
  "Roadmap ID": "Roadmap ID",
};
const collator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});
const norm = (s: string) =>
  s
    .toLocaleLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[‐‑–—]/g, "-");
function fields(book: Book, tab: Tab, row: Row, field: string) {
  if (tab === "roadmap" && field === "Journey ID")
    return book.linked(row.id).map((x) => x.values["Journey ID"]);
  if (tab === "roadmap" && field === "Feature group")
    return [book.dev.get(row.id)?.values[field] || ""];
  return [row.values[field]];
}
function groupName(book: Book, tab: Tab, row: Row) {
  if (tab === "roadmap" || tab === "order")
    return book.dev.get(row.id)?.values["Feature group"];
  if (tab === "rivals")
    return book.byName.get(row.values.Capability)?.values["Feature group"];
  if (tab === "features") return row.values["Feature group"];
}
function colClass(column: string) {
  if (column === developerColumn) return "developer-col";
  if (column === "Rank" || column === "Dev. rank") return "rank";
  if (column === "Progress") return "goalbar";
  if (column === "Built / total") return "total";
  if (
    column === "Roadmap ID" ||
    column === "Capability ID" ||
    column === "Journey ID" ||
    column === "Primary journey"
  )
    return "code";
  if (/status/i.test(column)) return "status";
  if (["Main steps", "Known evidence", "Overtone evidence"].includes(column))
    return "excerpt";
  if (["Known", "Overtone", "Role", "Supporting"].includes(column))
    return "short";
  return "";
}
function RivalLegend({ book }: { book: Book }) {
  return (
    <details className="remarks">
      <summary>How to read the comparison</summary>
      {book.source.rivals.notes.slice(2, 6).map((note) => (
        <p key={String(note[0])}>
          <b>{note[0]}</b> {note[3]}{" "}
          {["Known", "Overtone"].map((name) => (
            <span key={name}>
              {name}{" "}
              {
                book.data.rivals.filter((x) => x.values[name] === note[0])
                  .length
              }
            </span>
          ))}
        </p>
      ))}
    </details>
  );
}
export function Explorer({
  book,
  tab,
  open,
  filter,
  value,
}: {
  book: Book;
  tab: Tab;
  open: (id: string) => void;
  filter: string;
  value: string;
}) {
  const view = views[tab],
    sheet = book.source[tab];
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>(
    filter && view.filters.includes(filter) ? { [filter]: value } : {},
  );
  const [full, setFull] = useState(false);
  const [sort, setSort] = useState({
    field: tab === "roadmap" ? "Rank" : tab === "order" ? "Dev. rank" : "",
    dir: 1,
  });
  const title = titleColumn[tab];
  const columns = full ? [...sheet.headers] : view.columns;
  if (full && view.columns.includes(developerColumn)) {
    columns.splice(columns.indexOf(title) + 1, 0, developerColumn);
  }
  const lookup = useDeveloperLookup(tab);
  const developer = (row: Row) => lookup(row.id, row.values["Proposal ID"]);
  const all = book.data[tab];
  const tokens = norm(query).trim().split(/\s+/).filter(Boolean);
  const rows = all.filter((r) => {
    if (
      !view.filters.every(
        (f) => !filters[f] || fields(book, tab, r, f).includes(filters[f]),
      )
    )
      return false;
    if (!tokens.length) return true;
    const extra =
      tab === "roadmap"
        ? book.byRoadmap(r.id).map((f) => f.id)
        : tab === "journeys"
          ? book
              .usage(r.id)
              .flatMap((l) => [
                l.values.Capability,
                l.values["Capability ID"],
                l.values["Roadmap ID"],
              ])
          : [];
    const update = developer(r);
    const haystack = norm(
      [
        r.id,
        groupName(book, tab, r),
        update?.developerStatus,
        update?.developerRank,
        ...Object.values(r.values),
        ...extra,
      ].join(" "),
    );
    return tokens.every((w) => haystack.includes(w));
  });
  if (sort.field) {
    const by = sort.field === "Built / total" ? "Built" : sort.field;
    rows.sort((a, b) => {
      if (by === developerColumn) {
        const x = developerOrder(developer(a)),
          y = developerOrder(developer(b));
        return x && y ? sort.dir * (x - y) : y - x;
      }
      const x = a.values[by],
        y = b.values[by];
      if (!x || !y) return Number(!x) - Number(!y);
      return (
        sort.dir *
        (Number.isFinite(+x) && Number.isFinite(+y)
          ? Number(x) - Number(y)
          : collator.compare(x, y))
      );
    });
  }
  const filtered = query || Object.values(filters).some(Boolean);
  function reset() {
    setQuery("");
    setFilters({});
  }
  function changeView() {
    setFull(!full);
    if (!view.columns.includes(sort.field) || sort.field === "Built / total")
      setSort({ field: "", dir: 1 });
  }
  return (
    <section className="explorer" aria-label={sheet.name}>
      <div className="toolbar">
        <div className="search">
          <MagnifyingGlassIcon aria-hidden />
          <input
            type="search"
            aria-label={`Search ${view.noun}`}
            placeholder={`Search ${view.noun}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="filters">
          {view.filters.map((f) => {
            const selected = filters[f] || "";
            const options = [
              ...new Set(
                all.flatMap((row) => fields(book, tab, row, f)).filter(Boolean),
              ),
            ].sort(collator.compare);
            if (selected && !options.includes(selected))
              options.unshift(selected);
            const label =
              f === "Known" || f === "Overtone" ? f : `All ${labels[f]}`;
            return (
              <label className={`select${selected ? " applied" : ""}`} key={f}>
                <span>
                  {selected
                    ? (f === "Known" || f === "Overtone" ? `${f} · ` : "") +
                      selected
                    : label}
                </span>
                <ChevronDownIcon />
                <select
                  aria-label={`Filter by ${f}`}
                  value={selected}
                  onChange={(e) =>
                    setFilters({ ...filters, [f]: e.target.value })
                  }
                >
                  <option value="">{label}</option>
                  {options.map((o) => {
                    const hint =
                      f === "Primary journey" || f === "Journey ID"
                        ? book.goals.get(o)?.values["Member goal"]
                        : f === "Roadmap ID"
                          ? book.dev.get(o)?.values["Roadmap feature"]
                          : null;
                    return (
                      <option value={o} key={o}>
                        {o}
                        {hint ? ` · ${hint}` : ""}
                      </option>
                    );
                  })}
                </select>
              </label>
            );
          })}
          {filtered && (
            <button className="clear" type="button" onClick={reset}>
              <Cross2Icon />
              Clear
            </button>
          )}
        </div>
        <div className="switch">
          <span role="status">
            {rows.length} of {all.length}
          </span>
          <fieldset className="toggle" aria-label="Table layout">
            <button
              type="button"
              title="Summary view"
              aria-label="Summary view"
              aria-pressed={!full}
              onClick={() => {
                if (full) changeView();
              }}
            >
              <RowsIcon />
            </button>
            <button
              type="button"
              title="All worksheet columns"
              aria-label="All worksheet columns"
              aria-pressed={full}
              onClick={() => {
                if (!full) changeView();
              }}
            >
              <TableIcon />
            </button>
          </fieldset>
          {canAddRow(tab) && <AddRow tab={tab} />}
        </div>
      </div>
      {tab === "rivals" && <RivalLegend book={book} />}
      {!full && (
        <div className="mobileSort">
          <label>
            Sort by{" "}
            <select
              value={sort.field}
              onChange={(e) => setSort({ field: e.target.value, dir: 1 })}
            >
              <option value="">Worksheet order</option>
              {view.columns.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-label="Reverse sort order"
            disabled={!sort.field}
            onClick={() => setSort({ ...sort, dir: -sort.dir })}
          >
            {sort.dir === 1 ? <ArrowUpIcon /> : <ArrowDownIcon />}
            {sort.dir === 1 ? "Ascending" : "Descending"}
          </button>
        </div>
      )}
      {!rows.length ? (
        <div className="empty">
          <MagnifyingGlassIcon />
          <h2>No matches</h2>
          <p>Try a different search or clear your filters.</p>
          <button className="download" type="button" onClick={reset}>
            Show all {view.noun}
          </button>
        </div>
      ) : (
        <div
          key={String(full)}
          className={`tablewrap ${tab}${full ? " full" : " compact"}`}
        >
          <table aria-label={sheets[tab]}>
            <thead>
              <tr>
                {columns.map((col) => {
                  const isSorted = sort.field === col;
                  const Arrow = isSorted
                    ? sort.dir === 1
                      ? ArrowUpIcon
                      : ArrowDownIcon
                    : CaretSortIcon;
                  return (
                    <th
                      key={col}
                      className={colClass(col)}
                      scope="col"
                      aria-sort={
                        isSorted
                          ? sort.dir === 1
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSort({ field: col, dir: isSorted ? -sort.dir : 1 })
                        }
                      >
                        {full ? col : short[col] || col}
                        <Arrow
                          aria-hidden
                          className={isSorted ? "sorted" : "sorter"}
                        />
                      </button>
                    </th>
                  );
                })}
                <th aria-label="Details" scope="col" className="last" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const group = groupName(book, tab, row);
                return (
                  <tr
                    key={row.id}
                    onClick={(e) => {
                      if (
                        (e.target as HTMLElement).closest("a,button") ||
                        window.getSelection()?.toString()
                      )
                        return;
                      open(row.id);
                    }}
                  >
                    {columns.map((col) => (
                      <td
                        key={col}
                        className={
                          colClass(col) + (col === title ? " title" : "")
                        }
                        data-label={short[col] || col}
                      >
                        {col === developerColumn ? (
                          <DeveloperCell
                            item={developer(row)}
                            proposalId={row.values["Proposal ID"]}
                          />
                        ) : col === title ? (
                          <>
                            <button
                              type="button"
                              onClick={() => open(row.id)}
                              aria-haspopup="dialog"
                            >
                              {row.values[title]}
                            </button>
                            {group && !full && <small>{group}</small>}
                            {!full && row.values["Added by"] && (
                              <small>Added by {row.values["Added by"]}</small>
                            )}
                          </>
                        ) : (
                          <div className="entry">
                            <Cell name={col} row={row} />
                          </div>
                        )}
                      </td>
                    ))}
                    <td className="last">
                      <ChevronRightIcon aria-hidden />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
