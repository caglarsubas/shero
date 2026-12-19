"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { ReloadIcon } from "@radix-ui/react-icons";
import type { Metrics, Rate } from "../../../packages/contracts/metrics";
import { request } from "./shared";
import "./metrics.css";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const percent = (n: number | null) =>
  n === null ? "Unavailable" : `${number.format(100 * n)}%`;
const fraction = (r: Rate) =>
  r.total ? `${r.count} / ${r.total} · ${percent(r.rate)}` : "Unavailable";
const hours = (n: number | null) =>
  n === null ? "Unavailable" : `${number.format(n)} h`;
const seconds = (n: number | null) =>
  n === null ? "Unavailable" : `${number.format(n / 1000)} s`;

function Lines({ rows }: { rows: [string, string | number][] }) {
  return (
    <dl className="metric-lines">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Results({ data }: { data: Metrics }) {
  const { pairs, access, reports, activity, pool, modes } = data;
  return (
    <>
      <p className="small">
        Synthetic service records · Updated{" "}
        <time dateTime={data.as_of}>
          {new Date(data.as_of).toLocaleString("en-US", {
            timeZone: "America/New_York",
            dateStyle: "medium",
            timeStyle: "short",
          })}{" "}
          DC
        </time>
      </p>
      <div className="metric-highlight">
        <h3>28-day member reach</h3>
        <strong>
          {data.reach
            ? fraction(data.reach)
            : data.mature
              ? "Withheld"
              : "Follow-up underway"}
        </strong>
        <p>
          {data.entrants} first ready · {data.mature} complete · {data.pending}{" "}
          still in follow-up
        </p>
        <p className="small">
          Each person counts once after 28 days and seven days for replies,
          including those who received no offer. Success requires a confirmed
          first date in their window and two private yeses.
        </p>
      </div>
      <details>
        <summary>First dates and feedback</summary>
        {pairs ? (
          <>
            <p className="small">
              Cumulative pair observations so far. Each pair counts once, even
              across intake dates.
            </p>
            <Lines
              rows={[
                ["Jointly confirmed dates", pairs.confirmed],
                ["Mutual interest", pairs.positive],
                ["Date quality", fraction(pairs.quality)],
                ["Feedback coverage", fraction(pairs.coverage)],
                ["One attendance report", pairs.one_sided],
                ["Disputed attendance", pairs.disputed],
                ["Both said they did not meet", pairs.not_met],
                ["Attendance unknown", pairs.unknown],
              ]}
            />
            <p className="small">
              Quality counts two yeses among pairs with two answers. Unsure is
              an answer. Missing and skipped replies stay unknown.
            </p>
            {!!pairs.confirmed && (
              <p>
                Across all confirmed dates, unresolved feedback leaves a
                possible range of {percent(pairs.lower.rate)} to{" "}
                {percent(pairs.upper.rate)} for mutual interest.
              </p>
            )}
          </>
        ) : (
          <p>
            Withheld until at least {data.minimum_group} people have
            participated in connections.
          </p>
        )}
      </details>
      <details>
        <summary>Access and waiting time</summary>
        <Lines
          rows={[
            ["Offer access within 28 days", fraction(access.offer_access)],
            ["People reached by an offer", access.delivered],
            ["No offer recorded", access.never_offered],
            [
              "Share without an offer",
              percent(
                access.delivered + access.never_offered
                  ? access.never_offered /
                      (access.delivered + access.never_offered)
                  : null,
              ),
            ],
            ["Anonymous after deletion", access.erased],
            ["Total offers delivered to members", access.total_exposures],
            ["More than one offer", access.repeated],
            ["Highest individual share", percent(access.largest_share)],
            ["Waits of 14 days or more", access.waits_14d],
            ["Currently due for human review", data.escalations],
            ["Median observed wait", hours(access.median_wait_hours)],
            ["Longest observed wait", hours(access.max_wait_hours)],
          ]}
        />
        <p className="small">
          Offer access includes everyone whose 28-day window has closed. Time
          runs from first readiness to first delivery, or through this snapshot
          for {access.censored} people still without an offer. Anonymous entries
          remain in reach but have no link to delivery history.
        </p>
        {pool ? (
          <Lines
            rows={[
              ["Ready now", pool.ready],
              ["Median reciprocal choices", pool.median ?? "Unavailable"],
              ["No choices", percent(pool.zero_share)],
              ["One or two choices", pool.one_or_two],
              ["Three or more choices", pool.three_or_more],
              ["Maximum pair coverage", percent(pool.coverage)],
            ]}
          />
        ) : (
          <p className="small">
            Live pool statistics require at least {data.minimum_group} ready
            people.
          </p>
        )}
      </details>
      {(
        [
          ["Fairness across input modes", modes],
          ["Voluntary group comparison", data.voluntary],
        ] as const
      ).map(([title, groups]) => (
        <details key={title}>
          <summary>{title}</summary>
          {groups === data.voluntary && (
            <p className="small">
              Includes only research volunteers who explicitly joined or skipped
              a community.
            </p>
          )}
          {groups.length ? (
            groups.map((group) => (
              <section key={group.mode}>
                <h3>
                  {
                    {
                      text: "Text",
                      voice: "Voice",
                      mixed: "Text and voice",
                      joined: "Joined",
                      skipped: "Skipped",
                    }[group.mode]
                  }
                </h3>
                <Lines
                  rows={[
                    ["First ready", group.entrants],
                    ["Received an offer", group.delivered],
                    ["Offers delivered", group.total_exposures],
                    ["No offer recorded", group.never_offered],
                    ["Median observed wait", hours(group.median_wait_hours)],
                    ["Confirmed corrections", group.corrections],
                    ["Verification retries", group.retries],
                    ["Appeals", group.appeals],
                  ]}
                />
              </section>
            ))
          ) : (
            <p>
              Comparisons require two or more groups and at least{" "}
              {data.minimum_group} people in every group. Small groups stay
              hidden.
            </p>
          )}
        </details>
      ))}
      <details>
        <summary>Private report timing</summary>
        <Lines
          rows={[
            ["Eligible first attempts", reports.n],
            ["Within 60 seconds", reports.on_time],
            [
              "90th percentile",
              reports.n && reports.p90_ms === null
                ? "Missed"
                : seconds(reports.p90_ms),
            ],
            ["Successful runs only", seconds(reports.successful_p90_ms)],
            ["Failed", reports.failed],
            ["Timed out", reports.timed_out],
            ["In progress", reports.pending],
            ["Withdrawn", reports.withdrawn],
            ["Superseded", reports.superseded],
            ["Retries", reports.retries],
          ]}
        />
        <p className="small">
          {reports.meets_target === null
            ? "No final timing result."
            : reports.meets_target
              ? "90% target met in this sample."
              : "90% target missed in this sample."}{" "}
          Failed and timed-out requests rank last. Retries never replace first
          attempts. Local timings do not establish live performance.
        </p>
      </details>
      <details>
        <summary>Service activity and safety</summary>
        <Lines
          rows={[
            ["Interviews started", activity.interviews],
            ["Finished", activity.finished],
            ["Missed speech turns", activity.misses],
            ["Recovered by typing", activity.recoveries],
            ["Confirmed corrections", activity.corrections],
            ["Verification retries", activity.verification_retries],
            ["Verification appeals", activity.appeals],
            ["Reviews on hold", activity.held],
            ["Released proposals", activity.proposals],
            ["Delivered to both", activity.delivered_pairs],
            ["Expired", activity.expired],
            ["Mutually accepted", activity.accepted],
            ["Agreed plans on record", activity.agreed_plans],
            ["Members paused", activity.paused],
            ["Help requests", activity.tickets],
            ["Safety reports", activity.reports],
            ["Cases with a response", activity.cases_opened],
            ["Median first response", hours(activity.response_median_hours)],
          ]}
        />
        {data.holds ? (
          <Lines
            rows={[
              ["Clarification holds", data.holds.clarify],
              ["Fit holds", data.holds.fit],
              ["Safety holds", data.holds.safety],
              ["Intent holds", data.holds.intent],
            ]}
          />
        ) : (
          activity.held > 0 && (
            <p className="small">
              Hold reasons require at least {data.minimum_group} people per
              reason.
            </p>
          )
        )}
        <p className="small">
          A plan cannot establish attendance. Response timing requires at least{" "}
          {data.minimum_group} cases with a recorded action.
        </p>
      </details>
    </>
  );
}

export function MetricsPanel() {
  const requestNumber = useRef(0);
  const [data, setData] = useState<Metrics | null>(null);
  const [error, setError] = useState(false);
  const refresh = useCallback(() => {
    const token = ++requestNumber.current;
    setError(false);
    setData(null);
    request<Metrics>("operations/metrics")
      .then((result) => {
        if (token === requestNumber.current) setData(result);
      })
      .catch(() => {
        if (token === requestNumber.current) setError(true);
      });
  }, []);
  useEffect(() => {
    refresh();
    return () => {
      requestNumber.current++;
    };
  }, [refresh]);
  return (
    <section className="service-metrics" aria-labelledby="metrics-title">
      <div className="row">
        <h2 id="metrics-title">Service metrics</h2>
        <button type="button" onClick={refresh} disabled={!data && !error}>
          <ReloadIcon aria-hidden />
          {error ? "Try again" : "Refresh metrics"}
        </button>
      </div>
      {data ? (
        <Results data={data} />
      ) : (
        <p role="status">
          {error
            ? "Service metrics are unavailable."
            : "Loading service metrics…"}
        </p>
      )}
    </section>
  );
}
