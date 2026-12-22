import { useEffect, useRef } from "react";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  Cross2Icon,
} from "@radix-ui/react-icons";
import { type Book, type Row, type Tab, sheets } from "./model";
import { Cell, Status, titleColumn } from "./cells";
import { RowTeam } from "./team";

function target(sheet: Tab, item: string) {
  return `#${new URLSearchParams({ sheet, item })}`;
}
function Related({
  sheet,
  items,
  book,
}: {
  sheet: Tab;
  items: Row[];
  book: Book;
}) {
  return (
    <div className="related">
      {items.map((x) => {
        const v = x.values;
        const id = sheet === "features" ? v["Capability ID"] : v["Journey ID"];
        const label = sheet === "features" ? v.Capability : v["Member goal"];
        const role = v.Role;
        return (
          <a href={target(sheet, id)} key={x.id}>
            <span className="small-id">{id}</span>
            <span>
              {label}
              {role && (
                <small>
                  {role}
                  {role === "Supporting"
                    ? ` · ${v["What it does in this journey"]}`
                    : ""}
                </small>
              )}
            </span>
            {sheet === "features" && (
              <Status text={book.caps.get(id)?.values.Status ?? ""} />
            )}
            <ChevronRightIcon aria-hidden />
          </a>
        );
      })}
    </div>
  );
}
function Fields({ row, columns }: { row: Row; columns: string[] }) {
  return (
    <dl>
      {columns.map((name) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            <Cell name={name} row={row} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function Details({
  row,
  tab,
  book,
  close,
}: {
  row: Row;
  tab: Tab;
  book: Book;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const v = row.values;
  const road = tab === "roadmap" || tab === "order",
    journey = tab === "journeys";
  const dev = book.dev.get(row.id);
  const cap = book.caps.get(v["Capability ID"] || row.id);
  const members = journey
    ? book.usage(row.id)
    : road
      ? book.byRoadmap(row.id)
      : [];
  const fields = book.source[tab].headers.filter(
    (name) =>
      ![
        titleColumn[tab],
        "Linked capabilities",
        "Added by",
        "Proposal ID",
        "Added at (UTC)",
      ].includes(name) &&
      (v[name] || !["Approved by", "Approved at (UTC)"].includes(name)),
  );
  const roadID = cap?.values["Roadmap ID"];
  const allRoles = cap ? book.roles(cap.id) : [];
  return (
    <dialog
      ref={ref}
      aria-labelledby="detail-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
    >
      <div className="drawer">
        <div className="drawerbar">
          <span>{sheets[tab]}</span>
          <button type="button" aria-label="Close details" onClick={close}>
            <Cross2Icon />
          </button>
        </div>
        <h2 id="detail-title">{v[titleColumn[tab]]}</h2>
        <RowTeam target={`${tab}:${row.id}`} values={v} />
        {(tab === "roadmap" || journey) && (
          <div className="drawerprogress">
            <Cell row={row} name="Progress" />
            <span>
              {v.Total === "0"
                ? "No primary capabilities yet"
                : `${v.Built} of ${v.Total} built locally`}
            </span>
          </div>
        )}
        {journey && (
          <Fields row={row} columns={["Main steps", "Outcome or recovery"]} />
        )}
        {road && tab === "roadmap" && dev && (
          <Fields
            row={dev}
            columns={[
              "Current status",
              ...(book.verified ? [book.verified] : []),
              "Remaining work",
            ]}
          />
        )}
        {((!road && !journey) || tab === "order") && (
          <Fields row={row} columns={fields} />
        )}
        {cap && (
          <>
            <h3>Related records</h3>
            <div className="links">
              {roadID && (
                <a href={target("roadmap", roadID)}>
                  {roadID} · {book.dev.get(roadID)?.values["Roadmap feature"]}
                  <ArrowRightIcon />
                </a>
              )}
              {tab !== "features" && (
                <a href={target("features", cap.id)}>
                  {cap.id} · Capability details <ArrowRightIcon />
                </a>
              )}
              {tab !== "rivals" &&
                book.comparison.has(cap.values.Capability) && (
                  <a href={target("rivals", cap.id)}>
                    Compare Known and Overtone <ArrowRightIcon />
                  </a>
                )}
            </div>
            <h3>Customer journeys · {allRoles.length}</h3>
            <Related sheet="journeys" items={allRoles} book={book} />
          </>
        )}
        {(journey || road) && (
          <>
            <h3>
              {journey ? "Journey coverage" : "Linked capabilities"} ·{" "}
              {members.length}
            </h3>
            <Related sheet="features" items={members} book={book} />
            <div className="links">
              <a
                href={`#${new URLSearchParams({ sheet: "coverage", filter: journey ? "Journey ID" : "Roadmap ID", value: row.id })}`}
              >
                View in journey coverage <ArrowRightIcon />
              </a>
              {road && (
                <a
                  href={target(tab === "roadmap" ? "order" : "roadmap", row.id)}
                >
                  {tab === "roadmap"
                    ? "Development order and evidence"
                    : "View roadmap progress"}
                  <ArrowRightIcon />
                </a>
              )}
            </div>
            {tab !== "order" && (
              <>
                <h3>Worksheet details</h3>
                <Fields
                  row={row}
                  columns={fields.filter(
                    (c) =>
                      ![
                        "Main steps",
                        "Outcome or recovery",
                        "Progress",
                        "Review status",
                      ].includes(c),
                  )}
                />
              </>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
