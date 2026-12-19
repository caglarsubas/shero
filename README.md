# Shero · local mobile rehearsal

Type or play a generated answer, check what Shero heard and decide what to use or share. A separate Node worker prepares an optional private reflection. Use fictional answers only. Anyone with access to this local app can switch test identities. It cannot verify a person, release an introduction or reach a real provider.

## Start

Use Node 24.21.0, pnpm 11.23.0 and Docker with Compose v2 on macOS or Linux. Run from the repository root in a shell without provider credentials. Defaults work without a .env file.

```sh
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open [Shero on loopback](http://127.0.0.1:3210/join). The [health endpoint](http://127.0.0.1:3210/api/v1/health) checks PostgreSQL. Run `pnpm dev:worker --health` for a one-shot worker check.

PostgreSQL listens at 127.0.0.1:54439. Compose owns the project-specific volume. To change a conflicting Docker subnet, export `SHERO_SUBNET` with an unused private subnet. To use an existing **disposable** PostgreSQL 16 cluster instead of Compose, create an empty `shero_dev` and export `SHERO_DATABASE_URL` as in [.env.example](.env.example) with local credentials and port. The bootstrap user needs database and role creation, plus access to the postgres maintenance database. Only loopback and that development database name are accepted. Never point this project at a shared or production cluster.

## Try Finish with the worker off

1. Start only `pnpm dev:web`. Choose **Start as member A**, redeem the prefilled invitation, confirm account control, select the DC adult fixture and allow service processing. Research can stay off. Choose **Start typing**. No microphone is needed.
2. Send “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Then send “Keep ROUTE-X private.” The local English adapter accepts short examples. If it cannot validate an answer, rephrase or skip.
3. Select **Prepare a private reflection**, then **Finish**. Approve only the proposed weekend-running wording for sharing. Try **Change a detail** with “I can travel 30 minutes.” Cancel once, then preview again and confirm. Check the portrait and reload.
4. In a second terminal start `pnpm dev:worker`. Open **My report**. After 90 seconds a stalled attempt shows a delay. At 180 seconds use **Retry**. A private edit leaves the profile alone. The report can also be deleted.
5. Use the top account menu to sign out. Under **Try another local account**, B–H have fresh invitation paths, I has a capacity-only invitation, and J has simulated checks and no candidate. Pause J and return. Only an explicit readiness decision resumes the fixture search. The reviewer sees prolonged waits only. Support, safety and organizer sessions are restricted.

A–H use the prefilled local DC invitation. Seeding again preserves progress. There is one interview per fixture. For failure recovery, start the worker with `SHERO_REPORT_FAILURE=1 pnpm dev:worker`, stop it, start normally and retry. Set `SHERO_REPORT_DELAY_MS=2000` for slower stage transitions.

## Try M2 with a fresh invitation

1. Start at [the community link](http://127.0.0.1:3210/join/community) with A for the failed-check path, or B–H for a first-try pass. Use a member who has not redeemed an invitation. Complete the DC setup and **Continue to community choices**. **Skip community** leaves no membership. Joining privately lets you change matching and disclosure independently or leave later.
2. Choose **Continue interview**. You can start typing, talk or come back later. Choose **Talk** and **Allow simulated voice**. Play **Background noise**, then **Type instead**. Send “I run on Sundays. I can travel 20 minutes.” On another turn try **Talk**, **Show partial** and switch to typing. Send or discard the draft before finishing. Playback of an answer submits it when the clip ends.
3. Request the reflection and finish. Open **Photos and verification**, add and share Park, then start simulated checks. A can request an appeal and retry. Optional quick details can be skipped. Under **About me**, decline alerts. The report stays available independently.
4. Under **Review my details** choose **Change a detail**, select **Correct running day** and play the correction. Check the Saturday preview, confirm once and reload. Matching also needs confirmed, permitted essentials and a fresh choice to meet within 14 days. No introductions are sent.
5. Explore **Help** to withdraw permissions, report a bug or reach the Safety Center. **Delete account** permanently removes that fixture’s profile and ends its sessions. Its login remains for restricted safety reporting, and existing safety categories remain on file. Seeding again cannot reopen it.

The rehearsal uses a small English vocabulary, pre-generated [audio samples](resources/docs/validation/m2/audio.md), illustrated portraits and scripted verification events. It never accesses a microphone or camera. Keep this tab open for unsent drafts. Alerts stay in the local inbox. Nobody monitors local support or safety submissions.

## Verify and stop

```sh
pnpm exec playwright install chromium --only-shell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm benchmark:finish
pnpm benchmark:modes
```

Tests require PostgreSQL. They create separate marked databases named `shero_test_unit`, `shero_test_e2e`, `shero_test_benchmark` and `shero_test_modes` and reset only the marked fixtures. Browser services bind to 127.0.0.1 on 33212 and 33213. Run one copy of each suite at a time. Finish writes real elapsed durations to `.local/benchmark.json`. Modes writes scripted clock and recovery checks to `.local/modes.json`. The browser suite saves fictional screenshots under `.local/inspection`.

Press Ctrl-C in each running terminal, then `docker compose stop db`. To remove this project's containers and network while retaining the database, run `docker compose down` without volume removal. No reset command targets development. Migrations are forward-only and transactional. Keep the volume and use a fresh isolated database for rollback rehearsals.

See the [build evidence](resources/docs/BUILD_STATUS.md) and [handoff](resources/docs/Shero_Coding_Agent_Handoff.md) for coverage and remaining work.
