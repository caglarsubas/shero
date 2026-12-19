"use client";

import { useEffect, useState } from "react";
import { ReloadIcon } from "@radix-ui/react-icons";
import {
  cap,
  categories,
  purposes,
  type Costs,
} from "../../../packages/contracts/costs";
import { request, useApp, Next } from "./shared";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export function CostPanel() {
  const { run, busy, write } = useApp();
  const [state, setState] = useState<Costs>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request<Costs>("operations/costs", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return (
    <section aria-labelledby="cost-heading">
      <div className="row">
        <h2 id="cost-heading">Provider allowance</h2>
        <button
          type="button"
          disabled={busy || (!state && !failed)}
          onClick={() =>
            run(async () => {
              setState(await request<Costs>("operations/costs"));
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
        <>
          <p role="status">
            <strong>{dollars(state.remaining)} left</strong> of{" "}
            {dollars(state.limit)} simulated · Actual spend{" "}
            {dollars(state.actual)}
          </p>
          <p className="small">
            Voice, models and tools share one budget. Each simulated speech
            request and report draft uses one test cent, including retries.
            These are fictional amounts.
          </p>
          {state.groups.length > 0 && (
            <ul>
              {state.groups.map((g) => (
                <li key={g.kind + g.purpose}>
                  {g.kind} · {g.purpose} · {g.calls} attempts ·{" "}
                  {dollars(g.simulated_cents)}
                </li>
              ))}
            </ul>
          )}
          {state.remaining === 0 ? (
            <p>
              New admissions and simulated provider calls have stopped. Typed
              review and safety tools stay available.
            </p>
          ) : (
            <details>
              <summary>Record a simulated cost</summary>
              <p className="small">
                This adds a permanent entry to this local rehearsal. Reaching
                the cap pauses new admissions and simulated provider calls.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = new FormData(form);
                  run(async () => {
                    setState(
                      await write<Costs>("operations/costs", {
                        kind: data.get("kind"),
                        purpose: data.get("purpose"),
                        simulated_cents: Number(data.get("cents")),
                      }),
                    );
                    form.reset();
                  }, "Simulated cost recorded.");
                }}
              >
                <label>
                  Service
                  <select name="kind" defaultValue="tool">
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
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
                    name="cents"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={Math.min(state.remaining, cap)}
                    required
                  />
                </label>
                <Next type="submit">Record test cost</Next>
              </form>
            </details>
          )}
        </>
      )}
    </section>
  );
}
