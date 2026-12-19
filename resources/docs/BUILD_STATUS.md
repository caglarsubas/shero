# Shero · M0 through M2

**19 December 2026 · Local synthetic rehearsal · Enrollment closed**

Engineering evidence owner is Codex. Product decisions and any future release belong to Şirin Uzuner. [M0 and M1](https://github.com/caglarsubas/shero/commit/0ed1c27f96b8c79eb5a0a0ef9a56fd2e42a0f173) are on remote main with the original results and evidence. This snapshot includes [M2](#m2--voice-setup-and-trust) with the local verification evidence. The implementation uses the eight 19 December specifications and the [supplementary market and engineering guide](Shero_Market_Research_and_Engineering_Guide.md). No invitations went out and there was no external AI, microphone capture, payment, deployment or infrastructure change outside the local machine.

## M0 and M1 baseline and reproduction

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

## M0 and M1 verification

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

## M1 Finish measurements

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

## M1 limits

- Only fictional data is appropriate. English input uses a limited grammar. Unsupported or sensitive turns are rejected before retention. The worker prunes expired evidence after 90 days. Preview validity is ten minutes. Submitted turns persist. Unsent drafts stay in memory and can be lost when leaving the page.
- Simulated identity, a local waitlist, category-only help tickets and the reviewer wait queue provide no operational assurance or staffed response. There are no live pairings, cards, openers or real alerts. Disclosure tests cover inputs to those future surfaces. No live timing, user comprehension study, physical device, assistive technology speech output or staging test was performed.

## M2 · Voice, setup and trust

This increment uses the same nine source documents. The handoff sets the milestone boundary, the product description and decision record set member permissions, and the roadmap keeps enrollment closed. S03–S08 and the conversation cases define the interaction. The blueprint's two-browser walkthrough, the acceptance matrix and the guide's MK-05 and mode measurements drive the tests. The nine source files remain unchanged.

**Try it locally.** Follow [the M2 walkthrough](../../README.md#try-m2-with-a-fresh-invitation). Open [the community link](http://127.0.0.1:3210/join/community) as a fresh A, skip membership and play the noise sample. Switch to typing and send “I run on Sundays. I can travel 20 minutes.” Request a reflection and finish with only the web process running. Add Park, choose to share it and try the failed check, appeal and retry. Decline alerts. Start the worker and use a spoken preview to change the running day to Saturday. Reload and compare with a separate reviewer session. This exercise uses the existing fictional identities. B–H pass their first simulated check. J retains the approved wait fixture.

| Changed paths | Behavior |
|---|---|
| `apps/web/app` and `apps/web/public/voice` | Simulated playback, text recovery, review and reflection corrections, photos, community choices, alerts, Safety Center and account settings. The browser policy in `apps/web/next.config.mjs` disables microphone and camera access. |
| `packages/contracts`, `packages/domain` and `packages/providers` | Typed events and checks, server clock rules, separate community uses, constrained private edits, clip-events-v1 and synthetic-checks-v1. |
| `packages/db` and `apps/worker/jobs.ts` | Owner-scoped capture IDs, revisions, readiness checks, consent withdrawal, account closure and a once-only local alert subject to permission at publication. |
| `tests`, `tests/browser` and `package.json` | PostgreSQL and Chromium regressions, clock and error measurement, a second session and a delayed worker. |

**Migration and rollback.** Apply `007_voice.sql`, `008_setup.sql` and `009_controls.sql` with `pnpm db:migrate`. They add timing and capture state, synthetic photos and checks, private choices, controls and the local inbox. The upgrade adds a shared lead only for preapproved fixture J. Migrating and seeding twice on the M1 database preserved all 14 actors and the existing interview, with zero report jobs, three J checks and one J photo. Keep the development volume. If reverting, stop both processes and use a separate instance restored from a compatible pre-upgrade snapshot. There is no down migration. Avoid restoring closed accounts into service. Full deletion reconciliation remains an M5 gate.

### M2 acceptance evidence

| Passed locally | Exercise and result |
|---|---|
| M2-01 · CR-03, CR-04, MK-05 | Short yes and no, silence, noise, interruption, mute, denial, disconnection and provider failure. A first miss offers typing and a second focuses the keyboard. After a switch, a late partial and final made no new turn. An unsent caption survived reconnect and separate-session voice withdrawal. Backgrounding during startup paused the acknowledged capture. |
| M2-02 · CR-02 | Review at 480 active voice seconds. One explicit opt-in permits 300 more seconds. Pauses, muted time and simulated processing stalls are excluded. A partial remains editable at both boundaries. Missing details remain unresolved. |
| M2-03 · CR-11 | Clarified whether to hide or forget the running route. Cancel, preview, confirm, replay and stale edit paths preserved the weekend activity. A spoken Saturday correction invalidated affected report content. The separate spoken observation edit left the profile unchanged. |
| M2-04 | Added, shared, reordered and removed portraits. Skipped optional details or previewed a quick change. Declining alerts persisted. Revocation and pause blocked pending alerts. Account closure ended sessions, cleared the profile and jobs, and left restricted category-only safety records and a safety-only identity. Reseeding did not reactivate it. Blocks and bug reports were separate. |
| M2-05 · MK-05 | Redeeming the District Walks link alone created zero membership rows. Private join, independent use and disclosure, withdrawal and leave were persisted. Both members' choices are required for the corresponding shared use. No directory or priority. |
| M2-06 · CR-10 | Rejected prohibited preferences, health details, unknown private edit vocabulary and unsupported uploads. One structured private alignment choice stayed out of member prose, the report and the disclosure inputs used in tests. |
| M2-07 | A failed first synthetic capture held eligibility through appeal. One successful retry and a duplicate callback gave one current decision. Account, adulthood and photo checks remain separate. Changing the photo set invalidates the prior approval. |
| Blueprint walkthrough | A finished with the worker stopped and used the review immediately. A held lease crossed the 90-second delay and 180-second timeout. Retry and worker restart published attempt two. Late delivery of attempt one could not overwrite it. A separate reviewer browser received 403 for interview, profile, report, community and photo reads. |

[Voice](validation/m2/voice.png) · [Appeal](validation/m2/photos-appeal.png) · [Community](validation/m2/community.png) · [Account](validation/m2/account.png) · [Audio provenance and limits](validation/m2/audio.md)

### M2 verification

**Passed in the workspace and an independent clean copy.** The repeat started without dependencies or compiled files on a separate empty PostgreSQL instance. All 113 checked application, package, test, script and configuration files matched the workspace byte for byte. The [clean run excerpt](validation/m2/clean-run.txt) includes the browser cases and build ID.

| Command or check | Final result |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm db:migrate`, `pnpm db:seed` | Clean install passed. Migrations and seeding succeeded twice on both the existing and empty databases. |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | Passed. No lint or type errors. |
| `pnpm test` | 70/70 across eight files with real PostgreSQL. |
| `pnpm test:e2e` | 22/22 in Chromium, no retries or skips. Includes the eight earlier browser journeys. |
| Browser inspection | 320, 390, 768 and 1440 CSS px, 200% CSS zoom, keyboard transitions and reduced motion. Checked overflow and minimum 44 px controls on the setup captures. |
| `pnpm dev` and `pnpm dev:worker --health` | Both services healthy. Community page and sample MP3 returned HTTP 200. J opened Home and all three simulated checks, then signed out with no browser errors. |

**Regression fixes.** An early test conflated elapsed time with active time. It now checks both across a long pause. The browser now waits for saved checkboxes to reflect the server result. A clean rerun exposed scheduled heading focus taking focus away from a newly selected field after Resume. The app respects the newer selection. A regression that moves focus before the next paint passed three consecutive runs. The entry test now explicitly pauses before reloading, since leaving an active interview can pause it. Starting with Talk requires a separate permission decision, and coming back later creates no interview.

**Mode checks.** `pnpm benchmark:modes` passed using the frozen clock and actors A–C with a fresh marked test database per mode. Each interview has five scripted answers at 2, 3 or 4 seconds per spoken turn, one second of simulated processing per clip, and twice the speaking interval for typing. Each confirmed one travel edit, replayed it once and produced one correction. Nearest-rank p90 here is the third observation of three.

| Script | Core completions | Active p90 | Elapsed p90 | Recovered by typing |
|---|---|---|---|---|
| Typed | 3/3 | 40 s | 40 s | No misses |
| Clips | 3/3 | 20 s | 25 s | No misses |
| Missed weekend clip then typing | 3/3 | 28 s | 33 s | 3/3 |

An injected miss used up to five scripted seconds before the switch. The deliberately mismatched scoring pair had six errors in seven reference words. Weekday, number, unit, negation, speaker and intent each registered a mismatch. These [scripted measurements](validation/m2/modes.json) exercise accounting and scoring. Actual recognition accuracy and human completion times are unknown.

### M2 Finish measurements

`pnpm benchmark:finish` passed on workspace build `vfie6K4UkGkRILNXC2Bkz`. The warmed app used a 390 × 844 foreground browser, loopback, three concurrent sessions per batch, real elapsed time and synthetic-reflection-v1 without an added delay. Apple M5 Max, arm64 Darwin 27.2.0, Node 24.21.0, PostgreSQL 16.13 and Chromium 161.0.8219.4. Local checks were running concurrently. Recomputed p90 at rank 27 directly from each group of 30 [individual measurements](validation/m2/finish.json).

| Measurement | Result | p90 |
|---|---|---|
| Interactive review, report requested | 30/30 within 2 s | 31.9 ms |
| Interactive review, report declined | 30/30 within 2 s | 18.3 ms |
| Interactive review, worker stopped | 30/30 within 2 s | 36.1 ms |
| Server acceptance to validated first publication | 30/30 within 60 s | 163 ms |
| Finish click to visible ready state | 30/30 observed | 1,047.8 ms |

No failed, timed out, withdrawn, superseded or retried first requests. Successful-only publication p90 was also 163 ms. The stopped worker left 30 requests queued. The declined group created no report jobs.

### Limits and next milestone

- The English grammar and private-edit vocabulary deliberately reject unknown wording. The synthetic clips use scripted events. They do not measure speech recognition, accents or microphone quality. Verification uses fictional checks and illustrations. No real audio, camera, provider, push delivery, pairing or staffed safety service is enabled.
- Unsent partials are memory-only. Closing the page can lose them. A browser that goes offline stops playback immediately. Until it reconnects, the server may count that interval toward the voice limit. Voice withdrawal invalidates the capture on the server. An active foreground page in a separate browser checks for withdrawal every two seconds when idle.
- Pending manual gates include authorized real-device speech and accessibility checks, screen-reader output, human comprehension, staging measurements, staffed safety and recourse, deletion and backup rehearsals, and owner sign-off. Keep enrollment closed. M3–M5 and MK-06–12 remain pending.
- **Start M3** with M3-01 and MK-06. Implement reciprocal eligibility and exact general-graph coverage. Keep G in the denominator, cover 6/7 with AD, BC and EF and 4/7 after blocking BC. Then test independent transactions racing over A and the last batch slot, permissions changing before dispatch, reviewer approval, truthful attribution and neutral expiry at 48 hours.
