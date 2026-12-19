"use client";

import { useEffect, useState } from "react";
import { ReloadIcon } from "@radix-ui/react-icons";
import {
  approvalPoint,
  buckets,
  categories,
  dailyLimit,
  interviewLimit,
  purposes,
  type Costs,
} from "../../../packages/contracts/costs";
import { request, useApp, Next } from "./shared";
import "./costs.css";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const path = "operations/costs";

function Ledger({
  state,
  update,
}: {
  state: Costs;
  update: (next: Costs) => void;
}) {
  const { run, write } = useApp();
  const [bucket, setBucket] = useState<keyof typeof buckets>("development");
  const maxHold =
    bucket === "pending" ? state.daily_available : state.available;
  const approval = state.approvals.at(-1);
  function submit(
    form: HTMLFormElement,
    fields: Record<string, string>,
    success: string,
  ) {
    const data = new FormData(form);
    const payload = {
      ...fields,
      ...Object.fromEntries(data),
      simulated_cents: Number(data.get("simulated_cents")),
    };
    run(async () => {
      update(await write<Costs>(path, payload));
      window.dispatchEvent(new Event("shero-allowance-changed"));
      form.reset();
    }, success);
  }
  return (
    <>
      <div className="allowance-balance">
        <p role="status">
          <strong>{dollars(state.remaining)} left</strong> of{" "}
          {dollars(state.limit)} simulated
          <br />
          Actual spend {dollars(state.actual)}
        </p>
        <dl>
          <div>
            <dt>Accrued</dt>
            <dd>{dollars(state.accrued)}</dd>
          </div>
          <div>
            <dt>Reserved</dt>
            <dd>{dollars(state.reserved)}</dd>
          </div>
          <div>
            <dt>For new calls today</dt>
            <dd>{dollars(state.daily_available)}</dd>
          </div>
        </dl>
        {state.alerts.length > 0 && (
          <p className="small">
            Thresholds reached · {state.alerts.map(dollars).join(" · ")}
          </p>
        )}
        {approval && (
          <p className="small">
            Owner allocation · {dollars(approval.ceiling)} total ceiling (
            {approval.reason})
          </p>
        )}
        {state.daily_available === 0 && (
          <p role="status">
            New admissions and simulated provider calls have stopped. Typed
            review and safety tools stay available.{" "}
            {state.remaining > 0 &&
              (state.available === 0
                ? "Further work needs a new local owner allocation."
                : "The daily limit resets at midnight in Washington, DC.")}
          </p>
        )}
      </div>
      <details>
        <summary>Limits and usage</summary>
        <p className="small">
          All amounts are fictional. Attempts use {dollars(state.daily_used)} of{" "}
          {dollars(dailyLimit)} per DC day. Each interview has a{" "}
          {dollars(interviewLimit)} limit across retries and reloads. New work
          stops at {dollars(approvalPoint)} unless the owner records a higher
          allocation within the ceiling.
        </p>
        <p className="small">
          Each voice attempt includes one cent for speech and one for
          extraction, even if abandoned. Each report draft uses a cent,
          including failed attempts and retries.
        </p>
        {state.groups.length > 0 && (
          <ul>
            {state.groups.map((g) => (
              <li key={g.kind + g.purpose}>
                {g.kind} · {g.purpose} · {g.calls}{" "}
                {g.calls === 1 ? "entry" : "entries"} ·{" "}
                {dollars(g.simulated_cents)}
              </li>
            ))}
          </ul>
        )}
      </details>
      {state.holds.length > 0 && (
        <details>
          <summary>Settle reservations ({state.holds.length})</summary>
          <p className="small">
            Enter the final cost once. Any unused amount returns to the
            allowance. Enter zero to release a reservation in full.
          </p>
          {state.holds.map((h) => (
            <form
              key={h.id}
              onSubmit={(e) => {
                e.preventDefault();
                submit(
                  e.currentTarget,
                  { action: "settle", id: h.id },
                  "Reservation settled.",
                );
              }}
            >
              <h3>
                {buckets[h.bucket]} · {h.kind} · {dollars(h.reserved_cents)}
              </h3>
              <label>
                Final cost in cents
                <input
                  name="simulated_cents"
                  type="number"
                  min={0}
                  max={h.reserved_cents}
                  inputMode="numeric"
                  required
                />
              </label>
              <Next type="submit">Settle reservation</Next>
            </form>
          ))}
        </details>
      )}
      {state.available > 0 && (
        <details>
          <summary>Reserve allowance</summary>
          <p className="small">
            Protect a commitment or set aside pending work. Settle it here when
            the cost is known.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(
                e.currentTarget,
                { action: "reserve" },
                "Reservation saved.",
              );
            }}
          >
            <label>
              Reserve for
              <select
                name="bucket"
                value={bucket}
                onChange={(e) =>
                  setBucket(e.target.value as keyof typeof buckets)
                }
              >
                {Object.entries(buckets).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Service />
            {maxHold > 0 ? (
              <>
                <label>
                  Reserve cents
                  <input
                    name="simulated_cents"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={maxHold}
                    required
                  />
                </label>
                <p className="small">Up to {dollars(maxHold)} available.</p>
                <Next type="submit">Save reservation</Next>
              </>
            ) : (
              <p>Today’s work allowance is used up.</p>
            )}
          </form>
        </details>
      )}
      {state.remaining > 0 && (
        <details>
          <summary>Record a simulated cost</summary>
          <p className="small">
            Only record costs already incurred without a reservation. This
            permanently adds fictional usage to the ledger.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(e.currentTarget, {}, "Simulated cost recorded.");
            }}
          >
            <Service />
            <label>
              Purpose
              <select name="purpose" defaultValue="evaluation">
                {purposes.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Test cents
              <input
                name="simulated_cents"
                type="number"
                inputMode="numeric"
                min={1}
                max={state.remaining}
                required
              />
            </label>
            <Next type="submit">Record test cost</Next>
          </form>
        </details>
      )}
    </>
  );
}

function Service() {
  return (
    <label>
      Service
      <select name="kind" defaultValue="tool">
        {categories.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  );
}

export function CostPanel() {
  const { run, busy } = useApp();
  const [state, setState] = useState<Costs>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request<Costs>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return (
    <section className="allowance" aria-labelledby="cost-heading">
      <div className="row">
        <h2 id="cost-heading">Provider allowance</h2>
        <button
          type="button"
          disabled={busy || (!state && !failed)}
          onClick={() =>
            run(async () => {
              setState(await request<Costs>(path));
              setFailed(false);
            })
          }
        >
          <ReloadIcon aria-hidden /> Refresh allowance
        </button>
      </div>
      {failed ? (
        <p role="alert">Couldn’t check the allowance. Refresh to try again.</p>
      ) : !state ? (
        <p role="status">Checking the allowance…</p>
      ) : (
        <Ledger state={state} update={setState} />
      )}
    </section>
  );
}
