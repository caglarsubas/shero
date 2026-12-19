"use client";

import { useCallback, useEffect, useState } from "react";
import { ReloadIcon } from "@radix-ui/react-icons";
import type { Deletions } from "../../../packages/contracts/deletion";
import { LocalTime } from "./introductions";
import { request } from "./shared";

export function DeletionPanel() {
  const [value, setValue] = useState<Deletions>();
  const [failed, setFailed] = useState(false);
  const refresh = useCallback((signal?: AbortSignal) => {
    request<Deletions>("operations/deletions", { signal })
      .then((result) => {
        if (!signal?.aborted) setValue(result);
      })
      .catch(() => {
        if (!signal?.aborted) setFailed(true);
      });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);
  return (
    <section aria-labelledby="deletion-heading">
      <div className="row">
        <h2 id="deletion-heading">Deletion checks</h2>
        <button
          type="button"
          disabled={!value && !failed}
          onClick={() => {
            setValue(undefined);
            setFailed(false);
            refresh();
          }}
        >
          <ReloadIcon aria-hidden />
          Refresh checks
        </button>
      </div>
      <p className="small">
        Local access ends immediately. A worker checks removal and requests
        deletion from five simulated processors. Safety evidence stays separate.
      </p>
      {failed ? (
        <p role="alert">Can’t check the deletion queue. Try refreshing.</p>
      ) : !value ? (
        <p role="status">Checking deletion requests…</p>
      ) : (
        <>
          <p role="status">
            <strong>{value.pending} pending</strong> · {value.reconciled}{" "}
            verified
          </p>
          {!!value.recent.length && (
            <details>
              <summary>Recent receipts · Pending first</summary>
              {value.recent.map((row) => (
                <div className="fact" key={row.receipt}>
                  <strong>Receipt {row.receipt.slice(0, 8)}</strong>
                  <p className="small">
                    Requested <LocalTime instant={row.requested_at} /> ·{" "}
                    {row.confirmed} of {row.total} processors confirmed
                  </p>
                  {row.reconciled_at ? (
                    <p>
                      Verified <LocalTime instant={row.reconciled_at} />
                    </p>
                  ) : row.code ? (
                    <p>
                      {row.code === "LOCAL_REVIEW"
                        ? "Local records need review."
                        : "Processor confirmation pending."}{" "}
                      The worker will retry.
                    </p>
                  ) : (
                    <p>Waiting for the worker.</p>
                  )}
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
