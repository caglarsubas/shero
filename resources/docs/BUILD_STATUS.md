# Shero · M0 and M1

**19 December 2026 · Local synthetic rehearsal · Enrollment closed**

Engineering evidence owner is Codex. Product decisions and any future release belong to Şirin Uzuner. M0 and M1 passed the local checks below. The implementation uses the eight 19 December specifications and the [supplementary market and engineering guide](Shero_Market_Research_and_Engineering_Guide.md). No invitations went out and there was no external AI, microphone capture, payment, deployment or infrastructure change outside the local machine.

## Baseline and reproduction

The initial workspace contained eight manually saved documents and no Git metadata. A separate fetch of main at `a909a9cf5e0697ae7549ab0ac112145d3f54abd0` found six identical files and two superseded 14 December versions, the handoff and decision record. All originals were copied and compared in a sibling archive before adopting the remote versions. The eight canonical files match main byte for byte.

The requested [guide commit](https://github.com/caglarsubas/shero/commit/1f4bb00095a1543cee82a5be61ec926cf8ba3c8f) adds only the ninth document. The remote copy matches the supplied file byte for byte. This M0 and M1 snapshot includes the application, this log and the sanitized verification evidence. The guide contributed the market-01 fixture and MK-01 through MK-04. The handoff still governs milestone scope.

[Setup and walkthrough](../../README.md) · [Acceptance matrix](Shero_Acceptance_Tests.md) · [Conversation cases](Shero_Conversation_and_Report_Spec.md)

```sh
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Use [the local app](http://127.0.0.1:3210/join). For a stopped worker use `pnpm dev:web` alone, then start `pnpm dev:worker` separately. The UI and API use local synthetic sessions. The production build has no default sign-in. The browser harness enables test access only on loopback against a separate test database.

| Location | Delivered |
|---|---|
| Root workspace, Compose, scripts, sample environment | Pinned Node 24.21.0, pnpm 11.23.0, TypeScript 6.0.3 in strict mode, lockfile, localhost services and quality commands |
| `apps/web` | Next.js 16.5.3 App Router, S01–S05, S07, text input, local accounts, Help and privacy actions, reviewer wait list and Node route handlers under /api/v1 |
| `packages/db` | PostgreSQL through pg, versioned SQL, receipt fingerprints, owner locks, session and consent checks, evidence history, private reports and staff-restricted wait projection |
| `packages/contracts`, `packages/domain`, `packages/providers` | Zod schemas, admission and search state, deterministic extraction, evidence validation, permitted projections, timing arithmetic, fixture-only adapters |
| `apps/worker` | Transactional outbox, SKIP LOCKED leases, committed report stages, current permission and source checks, recovery, timeout and expiry sweeps |
| `tests` | Real database, isolated synthetic clocks, injected errors, child-process kill and restart, mobile Playwright, benchmark and arithmetic tests |

**Migrations and rollback.** SQL files 001 through 004 and 006_sessions are applied in filename order in a transaction with checksums. They create the account and admission records, interview and evidence store, private jobs, question context and session receipts. Re-running seed skips existing identities. Migration failure rolls back that transaction. There is no down script or development reset. Stop web and worker, preserve the local volume and restore a compatible snapshot into a separate disposable instance before reverting application versions. Test cleanup requires both the reserved database name and its marker. No reset runs against shero_dev.

## Demonstration

- A–H have local invitations. I can request a capacity update only. J has three explicitly simulated checks, a completed profile, no counterpart and a DC review three days after initial seeding. Staff fixtures are reviewer, support, safety and organizer. Stable UUIDs end in 01–10 for members and 11–14 for staff, in that order.
- Start A with only service consent. Send “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Then send “Keep ROUTE-X private.” Opt into a private reflection and finish with the worker stopped. Confirm the running fact, allowing only “I enjoy weekend runs” for sharing.
- Preview “I can travel 30 minutes.” Cancel, preview again and confirm. Reload. The running day, private route and approved portrait remain intact. Start the worker, open the private reflection, preview an observation edit, then confirm or delete. B and the reviewer cannot read A’s evidence.
- Switch to J, check the next review and pause. Returning prompts a fresh readiness decision. The M1-09 browser test advances two weeks, explicitly reconfirms each week and shows the reviewer the prolonged wait without a transcript or report.

## Verification

The first M1-03 test was a Vitest integration test. It failed at collection because the greenfield repository had no API helpers. The same case now exercises a real transaction and confirms a fact before any worker is started. Browser coverage followed. After adding the supplemental cases, all five checks were repeated from a clean source copy with no installed dependencies or build artifacts and a separate empty PostgreSQL instance.

| Check | Final result |
|---|---|
| Frozen install, migrate and seed twice | Passed in both environments. 14 actors, one seeded interview and zero jobs after repeat seed. |
| `pnpm lint` and `pnpm typecheck` | Passed with no diagnostics |
| `pnpm test` | Passed all 42 tests across five files, including PostgreSQL |
| `pnpm build` | Passed. A separate forced demo-auth build failed as required with DEMO_DEPLOYMENT_REFUSED. |
| `pnpm test:e2e` | Passed all eight Chromium browser cases |
| Development smoke | Both processes started, web and worker health passed. J could sign in, read the scheduled review, open details and sign out. |

| Cases | Observed behavior |
|---|---|
| M0-01–03 | Safe repeat startup, missing marker refusal, deployment and credential rejection, isolated actors and inbox. A real worker killed after provider response recovered after the 30-second lease. Duplicate delivery had one durable effect. |
| M1-01 | Direct requests and UI enforce invitation capacity, area, account control, adulthood and service permission. The age lock now requires an explicit confirmation. No membership on redemption. |
| M1-02–03, CR-01, CR-05 | Adaptive multi-topic answer, skip, keyboard-only submission, denied microphone, interrupted acknowledgement, replay, pause and reload. Immediate owner review with zero or one job. |
| M1-04–06, CR-12, CR-14 | Persisted stages and second-device read. At 89 seconds normal progress, at 90 a delay, at 180 a timeout. Racing retries coalesced. Lease loss, rejected drafts, provider failure, edited evidence, withdrawal and deletion could not revive old content. |
| M1-07–08, CR-06–11, CR-13 | Unicode spans, subject, number, negation, timing and contradiction checks. Separate matching and disclosure, revoked and expired sources, scoped edits, stale confirmation rejection and idempotent replay. Tests use text or injected outputs. Only approved wording can enter the portrait. |
| M1-09 | Weekly reconfirmation, 14-day escalation, no exposed pool counts, honest missing date, pause and explicit return. |
| MK-01 | Repeated Finish over HTTP while offline with the same key, then opened the saved review in a new browser context. One closed interview, one receipt and exactly zero or one queued job according to permission. |
| MK-02 | All four combinations of matching and sharing on a confirmed fact. Neither output included an unconfirmed fact even with injected grant flags. |
| MK-03 | The market-01 fixture rejected Sunday for Saturday. The first run rejected the approved sentence because the example included a period. The allowlist now accepts the caption or complete sentence and preserves the exact choice. Cancelling, confirming and replaying a stale travel edit preserved the private route, separate Saturday matching value and general wording. No report job or evidence went to the worker. |
| MK-04 | Checked three distinct browser paths for capacity, pending verification and a 90-second report delay. Only the delayed report offered report navigation. No invented pool count or match promise. |
| Browser inspection | Welcome at 320, 390, 768 and 1440 CSS px, interview, review, report and waiting screens. Review tested with enlarged text and 200% CSS zoom. Reduced motion, keyboard focus, failure recovery, local-only requests and no microphone request checked. |

The frozen test clock starts at 2027-02-08T15:00:00Z. Adapter and policy versions are local-text-v1, typed-dc-1, synthetic-reflection-v1 and local-1. Expected rejection codes include SETUP_REQUIRED, KEY_REUSED, REPHRASE_PRIVATELY, INVALID_EVIDENCE, STALE and STALE_REPORT. A test helper that incorrectly required a non-null deleted report was fixed. An initial benchmark harness error in the browser callback was resolved before measurement. No final automated failures or skipped suites.

## Finish measurements

**Passed** on build `J-Fkqr_x6RgAv_Vj2jb8L`. Apple M5 Max, arm64 Darwin 27.2.0, Node 24.21.0, PostgreSQL 16.13 and Chromium 161.0.8219.4 over loopback. The command `pnpm benchmark:finish` used a warmed compiled app, 390 × 844 foreground mobile contexts, identical fictional text, three concurrent sessions per batch and real elapsed time. The fake worker had no added stage delay. The nearest-rank p90 is observation 27 of 30, with missing or failed attempts sorted last.

| Measurement | Timely or observed | p90 |
|---|---|---|
| Finish to enabled review, reflection requested | 30/30 within 2 s | 94.1 ms |
| Finish to enabled review, reflection declined | 30/30 within 2 s | 37.2 ms |
| Finish to enabled review, worker stopped | 30/30 within 2 s | 100.7 ms |
| Server acceptance to validated publication, first requests | 30/30 within 60 s | 340.0 ms |
| Finish click to visible ready status, including polling | 30/30 observed | 1,141.9 ms |

The normal first-attempt cohort had zero errors, timeouts, withdrawals, superseded attempts or retries. Successful-only publication p90 was also 340.0 ms. The stopped-worker cohort intentionally left 30 jobs queued and measured review only. The declined cohort created no report runs. These measurements demonstrate local fixture performance only.

[Sanitized per-session measurements](validation/m1/finish.json) · [Mobile welcome](validation/m1/welcome-390.png) · [Waiting fixture](validation/m1/waiting.png)

## Limits and M2

- Only fictional data is appropriate. English input uses a limited grammar. Unsupported or sensitive turns are rejected before retention. The worker prunes expired evidence after 90 days. Preview validity is ten minutes. Submitted turns persist. Unsent drafts stay in memory and can be lost when leaving the page.
- Simulated identity, a local waitlist, category-only help tickets and the reviewer wait queue provide no operational assurance or staffed response. There are no live pairings, cards, openers or real alerts. Disclosure tests cover inputs to those future surfaces. No live timing, user comprehension study, physical device, assistive technology speech output or staging test was performed.
- **Next change for M2** is a server-issued capture ID per voice turn. Invalidate it on pause or mode switch. Keep partials as unsent drafts, accept a final turn once and reject late callbacks. Start with MK-05, switching to text after a missed capture and receiving a late partial and final. Check that link redemption alone creates no membership. Use simulated events and synthetic audio for CR-02–04 and the spoken part of CR-11. Test interruption, denial, the second missed capture, and the eight plus five active-minute boundary. Then add S06, S08, verification appeal, alert choices, Safety Center and account controls. Rerun M0–M1 and M2-01–07. MK-05 through MK-12 and all M2–M5 suites are pending. Keep real enrollment closed pending the independent release gates.
