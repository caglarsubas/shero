"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { ReloadIcon } from "@radix-ui/react-icons";
import type { Metrics, Rate } from "../../../packages/contracts/metrics";
import { request, Next, useApp } from "./shared";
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

function Pilot({ data }: { data: Metrics }) {
  const {
    activity,
    conversion_14d: dates,
    interest_14d: interest,
    second_dates: second,
  } = data;
  const targets: [string, number | undefined, number][] = [
    ["Resolved proposals", activity.resolved, 24],
    ["Pairs accepted at least 14 days ago", dates?.total, 10],
    ["Confirmed first dates", dates?.count, 6],
    ["Both answered about interest", interest?.total, 5],
    ["Both wanted another date", interest?.count, 3],
  ];
  return (
    <details>
      <summary>Pilot feasibility</summary>
      <p className="small">
        One local rehearsal · {data.weekly.active} active now ·{" "}
        {activity.batches} {activity.batches === 1 ? "batch" : "batches"} with
        releases. Plan for 30–40 active members and repeat with a separate group
        before considering expansion.
      </p>
      <h3>Counts against targets</h3>
      <dl className="pilot-targets">
        {targets.map(([label, count, target]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <strong>{count ?? "Withheld"}</strong>
              {count === undefined ? " · target " : " of "}
              {target}
              {count !== undefined && (
                <span className="target-track" aria-hidden>
                  <span
                    style={{
                      width: `${Math.min(100, (100 * count) / target)}%`,
                    }}
                  />
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="small">
        The last four rows use the same 14-day cutoff and count each pair once.
        The targets guide staffing. Meeting them never authorizes release.
      </p>
      {(!dates || !interest) && (
        <p className="small">
          Feedback stays hidden when a group is too small or follow-up has just
          begun.
        </p>
      )}
      <h3>Across all batches</h3>
      <Lines
        rows={[
          ["Released proposals", activity.proposals],
          ["Delivered to both members", activity.delivered_pairs],
          ["Resolved through expiry", activity.expired],
          ["Cancelled before a decision", activity.cancelled],
          ["Distinct pairs who accepted", data.accepted_pairs],
          ["Agreed plans on record", activity.agreed_plans],
        ]}
      />
      <p className="small">
        A member decision that ends an offer, two acceptances or a 48-hour
        expiry resolve a proposal. Each staffed batch has at most five places
        for pairs.
      </p>
      <h3>Did they meet again?</h3>
      {second ? (
        <>
          <p className="second-total">
            <strong>{fraction(second.confirmed)}</strong>
            Second dates confirmed by both people as a share of all confirmed
            first dates. Missing replies stay in the total.
          </p>
          <Lines
            rows={[
              ["Both answered", fraction(second.coverage)],
              ["Only one answered", second.one_sided],
              ["Conflicting reports", second.disputed],
              ["Two replies including “not yet”", second.pending],
              ["Both said no", second.not_met],
              ["No answer from either", second.unknown],
            ]}
          />
          <p className="small">
            Both people must report the same later date. A plan or two yeses
            about interest cannot confirm it. Skipped and missing replies stay
            unknown.
          </p>
        </>
      ) : (
        <p className="small">
          Second dates require independent reports of the same later date.
          Results stay private until at least {data.minimum_group} people answer
          after a confirmed first date.
        </p>
      )}
    </details>
  );
}

function Weekly({ data }: { data: Metrics }) {
  const { weekly: w, pool, minimum_group } = data;
  const graph = (stats: Metrics["pool"], size: number) =>
    stats
      ? fraction({
          count: 2 * stats.max_pairs,
          total: stats.ready,
          rate: stats.coverage,
        })
      : size
        ? "Withheld"
        : "Unavailable";
  return (
    <details>
      <summary>Weekly service review</summary>
      <Lines
        rows={[
          ["Eligible leads", w.eligible_leads],
          ["Waiting for intake capacity", w.awaiting_capacity],
          ["Intake unfinished", w.intake_backlog],
          ["Awaiting review or setup", w.review_backlog],
          ["Newly ready in seven days", w.newly_ready],
        ]}
      />
      <p className="small">
        Leads confirmed DC, age and account control after redeeming an invite.
        Backlogs exclude paused members and anyone previously ready.
      </p>
      <h3>Who can receive an offer?</h3>
      <Lines
        rows={[
          ["Qualified and active", w.active],
          ["With a pending offer", w.pending_offer],
          ["In an introduction", w.connected],
          ["Ready for a new offer", w.ready],
          ["Waits due for review at 14 days", data.escalations],
        ]}
      />
      <p className="small">
        Active members renewed readiness or took part in an introduction in the
        last seven days. A new offer needs fresh checks, an open slot and
        availability within 14 days. Reviewers see individual waits.
      </p>
      <h3>Reciprocal coverage</h3>
      <div className="service-coverage">
        <div>
          All ready · {w.ready}
          <strong>{graph(pool, w.ready)}</strong>
        </div>
        <div>
          Modeled admissions · {w.admitted}
          <strong>{graph(w.admitted_pool, w.admitted)}</strong>
        </div>
      </div>
      <p className="small">
        The model assigns up to {w.staffed_seats} staffed places by longest
        wait, skipping people already served this batch. Coverage counts people
        who could pair at once out of everyone in the group, including those
        without options. Rates require {minimum_group} people. No offers are
        sent.
      </p>
    </details>
  );
}

const money = (value: number | null) =>
  value === null
    ? "Unavailable"
    : (value / 100).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
      });
function Economics({
  data,
  changed,
}: {
  data: Metrics;
  changed: (value: Metrics) => void;
}) {
  const { run, write } = useApp();
  const [valid, setValid] = useState(false);
  const { economics: e } = data;
  return (
    <details>
      <summary>Service costs and staff time</summary>
      <p className="small">
        Simulated cash includes acquisition and accrued provider costs, even for
        failed and abandoned attempts. Pending reservations and staff time stay
        separate.
      </p>
      <Lines
        rows={[
          ["Acquisition cash", money(e.acquisition_cents)],
          ["Accrued provider costs", money(e.provider_cents)],
          ["Total cash", money(e.cash_cents)],
          ["Staff time", `${e.labor_minutes} min`],
          [
            "Acquisition per first-ready member",
            money(e.acquisition_per_entrant),
          ],
          ["Cash per mutually accepted pair", money(e.cash_per_pair)],
          [
            "Cash per jointly confirmed date",
            !data.pairs && data.accepted_pairs
              ? "Withheld"
              : money(e.cash_per_date),
          ],
        ]}
      />
      <p className="small">
        All periods · {data.entrants} unique first-ready members and{" "}
        {data.accepted_pairs} distinct accepted pairs. Pauses and reservations
        leave the original member count intact.
      </p>
      <h3>Daily totals in DC</h3>
      {e.days.length ? (
        e.days.map((d) => (
          <section className="expense-day" key={d.day}>
            <h4>
              <time dateTime={d.day}>{d.day}</time>
            </h4>
            <Lines
              rows={[
                ["Acquisition", money(d.acquisition_cents)],
                ["Providers", money(d.provider_cents)],
                ["Staff time", `${d.labor_minutes} min`],
              ]}
            />
          </section>
        ))
      ) : (
        <p>No recorded costs or staff time.</p>
      )}
      <h3>Add a local entry</h3>
      <p className="small">
        Record only new acquisition costs or staff minutes for today. Include
        time spent on unsuccessful attempts and people still waiting. Provider
        charges appear automatically.
      </p>
      <form
        onChange={(event) => {
          const values = new FormData(event.currentTarget);
          setValid(
            Number(values.get("acquisition_cents")) +
              Number(values.get("labor_minutes")) >
              0,
          );
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          const acquisition_cents = Number(values.get("acquisition_cents"));
          const labor_minutes = Number(values.get("labor_minutes"));
          run(async () => {
            changed(
              await write<Metrics>("operations/metrics", {
                acquisition_cents,
                labor_minutes,
              }),
            );
            form.reset();
            setValid(false);
          }, "Local service entry saved.");
        }}
      >
        <label>
          Acquisition cents
          <input
            name="acquisition_cents"
            type="number"
            inputMode="numeric"
            min={0}
            max={25000}
            defaultValue={0}
            required
          />
        </label>
        <label>
          Staff minutes
          <input
            name="labor_minutes"
            type="number"
            inputMode="numeric"
            min={0}
            max={1440}
            defaultValue={0}
            required
          />
        </label>
        <Next type="submit" disabled={!valid}>
          Add service entry
        </Next>
      </form>
    </details>
  );
}

function Results({
  data,
  changed,
}: {
  data: Metrics;
  changed: (value: Metrics) => void;
}) {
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
      <Weekly data={data} />
      <Pilot data={data} />
      <details>
        <summary>First dates and feedback</summary>
        <h3>14-day pair conversion</h3>
        <p className="service-rate">
          {data.conversion_14d ? fraction(data.conversion_14d) : "Withheld"}
        </p>
        <p className="small">
          Of distinct pairs that first accepted at least 14 days ago, how many
          jointly confirmed a first date by this snapshot? Recent acceptances
          stay outside both counts. No mature pairs means unavailable.
        </p>
        <Lines
          rows={[
            ["All mutually accepted pairs", data.accepted_pairs],
            [
              "All jointly confirmed dates",
              pairs?.confirmed ?? (data.accepted_pairs ? "Withheld" : 0),
            ],
          ]}
        />
        {pairs ? (
          <>
            <p className="small">
              Cumulative pair observations so far. Each pair counts once, even
              across intake dates.
            </p>
            <Lines
              rows={[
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
      <Economics data={data} changed={changed} />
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
  const { busy } = useApp();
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
    window.addEventListener("shero-allowance-changed", refresh);
    return () => {
      window.removeEventListener("shero-allowance-changed", refresh);
      requestNumber.current++;
    };
  }, [refresh]);
  return (
    <section className="service-metrics" aria-labelledby="metrics-title">
      <div className="row">
        <h2 id="metrics-title">Service metrics</h2>
        <button
          type="button"
          onClick={refresh}
          disabled={busy || (!data && !error)}
        >
          <ReloadIcon aria-hidden />
          {error ? "Try again" : "Refresh metrics"}
        </button>
      </div>
      {data ? (
        <Results data={data} changed={setData} />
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
