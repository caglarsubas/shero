# Shero · local mobile rehearsal

Type or play a generated answer, check what Shero heard and decide what to use or share. A separate Node worker prepares an optional private reflection and handles local delivery and expiry. Use fictional answers only. Anyone with access to this local app can switch test identities. Introductions stay inside the rehearsal. Ask Shero can use a local LLM Engine for intent classification. Verification, delivery and speech stay simulated. There is no real contact.

## Start

Use Node 24.21.0, pnpm 11.23.0 and Docker with Compose v2 on macOS or Linux. Run from the repository root. Both `pnpm dev` and `pnpm dev:web` warm a [dedicated Ask Shero queue](resources/docs/validation/ask-default/README.md) before opening the web app. The default needs Python 3.10+, `lsof`, Ollama, the installed Ministral 3 8B model, memory for an extra loaded copy and the local LLM Engine virtual environment. No API key or download is needed. For a first run without these prerequisites, replace the last line below with `SHERO_ASK_ENGINE=0 pnpm dev`.

```sh
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open [Shero on loopback](http://127.0.0.1:3210/join). The [health endpoint](http://127.0.0.1:3210/api/v1/health) checks PostgreSQL. Run `pnpm dev:worker --health` for a one-shot worker check.

Choose the queue in the shell before startup. Stop with Ctrl+C to remove the private runtime and temporary credential. If private startup fails, Shero stops and leaves the shared service alone.

On Apple Silicon the launcher can restore normal scheduling when a previously active private queue drops into background scheduling and has runnable work. It leaves the shared service and system settings alone. [CPU load tests and limits](resources/docs/validation/ask-cpu/README.md) cover the eight-second fallback.

- `pnpm dev:web` starts just the web app and its private queue. `pnpm dev:isolated` remains an alias for the private web and worker rehearsal.
- `SHERO_ASK_ENGINE=0 pnpm dev` uses local rules without a model, even when shared settings exist.
- `SHERO_ASK_QUEUE=shared pnpm dev` opts in to a running loopback service. Supply all three `LLM_PROVIDER_` fields from [.env.example](.env.example) in the ignored root `.env` or together in the shell. Keep keys server-side. The same options work with `pnpm dev:web`.

Shero now names local session cookies by port and database. If you used an earlier version, sign in once again. You can then open the demo alongside a test without replacing the test login. Tabs on the same host, port and database still share a session.

PostgreSQL listens at 127.0.0.1:54439. Compose owns the project-specific volume. To change a conflicting Docker subnet, export `SHERO_SUBNET` with an unused private subnet. To use an existing **disposable** PostgreSQL 16 cluster instead of Compose, create an empty `shero_dev` and export `SHERO_DATABASE_URL` as in [.env.example](.env.example) with local credentials and port. The bootstrap user needs database and role creation, plus access to the postgres maintenance database. Only loopback and that development database name are accepted. Never point this project at a shared or production cluster.

## Live product workbook

Open the [local workbook](http://localhost:3211/) to search all six sheets and follow an item through its capabilities and customer journeys. Use the table icon to see every column. The viewer reads [Shero Capabilities](resources/docs/Shero_Capabilities.xlsx) after a save. A visible tab checks for changes every three seconds and retains the last successful view during a file replacement. The dashboard derives existing status, rank and comparison lookups from the saved inputs. Each capability counts once toward progress.

Caglar can view the workbook locally and sign in to the [team backlog](http://localhost:3211/#sheet=team) to comment, propose work and copy the permanent team link. Sirin and Melis sign in at that HTTPS address with their own accounts. Both services start at Mac login. Use **Add row** in Roadmap, Capabilities or Customer journeys. Once GPT-Astra approves a submission, the local service writes the new row and its attribution to Excel and refreshes the dashboard. Open an existing row to comment or see its history.

See [dashboard setup and team access](scripts/workbook/README.md) for automatic startup, sharing, personal invitations and verification. Run `pnpm dev:workbook` for a foreground server when the login agent is stopped. Run `pnpm test:workbook` for the reader, access, review and progress checks.

## Try Finish with the worker off

1. Start only `pnpm dev:web`. Choose **Start as member A**, redeem the prefilled invitation, confirm account control, select the DC adult fixture and allow service processing. Research can stay off. Choose **Start typing**. No microphone is needed.
2. Send “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Then send “Keep ROUTE-X private.” The local English adapter accepts short examples. If it cannot validate an answer, rephrase or skip.
3. Select **Prepare a private reflection**, then **Finish**. Approve only the proposed weekend-running wording for sharing. Try **Change a detail** with “I can travel 30 minutes.” Cancel once, then preview again and confirm. Check the portrait and reload.
4. In a second terminal start `pnpm dev:worker`. Open **My report**. After 90 seconds a stalled attempt shows a delay. At 180 seconds use **Retry**. A private edit leaves the profile alone. The report can also be deleted.
5. Use the top account menu to sign out. Under **Try another local account**, B–H have fresh invitation paths, I has a capacity-only invitation, and J has simulated checks and no candidate. Pause J and return. Only an explicit readiness decision resumes the fixture search. The reviewer can check prolonged waits and permitted pair previews. The safety role sees assigned connection reports. Support and organizer sessions are restricted.

A–H use the prefilled local DC invitation. Seeding again preserves progress. There is one interview per fixture. For failure recovery, start the worker with `SHERO_REPORT_FAILURE=1 pnpm dev:worker`, stop it, start normally and retry. Set `SHERO_REPORT_DELAY_MS=2000` for slower stage transitions.

## Try M2 with a fresh invitation

1. Start at [the community link](http://127.0.0.1:3210/join/community) with A for the failed-check path, or B–H for a first-try pass. Use a member who has not redeemed an invitation. Complete the DC setup and **Continue to community choices**. **Skip community** leaves no membership. Joining privately lets you change matching and disclosure independently or leave later.
2. Choose **Continue interview**. You can start typing, talk or come back later. Choose **Talk** and **Allow simulated voice**. Play **Background noise**, then **Type instead**. Send “I run on Sundays. I can travel 20 minutes.” On another turn try **Talk**, **Show partial** and switch to typing. Send or discard the draft before finishing. Playback of an answer submits it when the clip ends.
3. Request the reflection and finish. Open **Photos and verification**, add and share Park, then start simulated checks. A can request an appeal and retry. Optional quick details can be skipped. Under **About me**, decline alerts. The report stays available independently.
4. Under **Review my details** choose **Change a detail**, select **Correct running day** and play the correction. Check the Saturday preview, confirm once and reload. Matching also needs confirmed, permitted essentials, **Meeting preferences** and a fresh choice to meet within 14 days. A reviewer must release each introduction.
5. Explore **Help** to withdraw permissions, report a bug or reach the Safety Center. **Delete account** permanently removes that fixture’s profile and ends its sessions. Its login remains for restricted safety reporting, and existing safety categories remain on file. Seeding again cannot reopen it.

The rehearsal uses a small English vocabulary, pre-generated [audio samples](resources/docs/validation/m2/audio.md), illustrated portraits and scripted verification events. It never accesses a microphone or camera. Keep this tab open for unsent drafts. Alerts stay in the local inbox. Nobody monitors local support or safety submissions.

## Try M3 with a reviewer and two members

Stop any running Shero web and worker processes with Ctrl-C. From the root, run

```sh
pnpm install --frozen-lockfile
docker compose up -d --wait db
pnpm dev:pool
```

This starts both services against a separate **shero_pool_demo** database on the same loopback cluster. The launcher creates the database and seeds A–G once. It preserves decisions on restart and refuses to adopt an unmarked database. It leaves **shero_dev** alone. Check this worker with `SHERO_POOL_DEMO=1 pnpm dev:worker --health`.

Open [the rehearsal](http://127.0.0.1:3210/join) in three separate browser profiles. Tabs in one profile share a cookie. You can also sign out from the top menu and switch accounts for each step.

1. Choose **Try another local account** → **Staff · reviewer** → **Open session** → **Confirm staff access**. On a fresh pool the queue shows 6/7 eligible. **How coverage is counted** shows zero confirmed pairs. Expand **A + D**, inspect both cards and select **Request intent checks**.
2. Choose **Start as member A** in another profile. On Home select **My goal is current and I can meet within 14 days**. Do the same as **Member D** through **Try another local account**. The request keeps the other person's identity private.
3. As reviewer, select **Refresh**, expand **A + D**, select **Approve introduction**, confirm the card review and choose **Release introduction**. Both members now have 48 hours to decide.
4. Refresh Home as A and select **View introduction**. Expand **What they can see about me** and **Which of my changes did Shero check?**. Only A sees the travel correction. Choose **I’d like to meet**. As D, check that A’s answer stays private and make the same choice. Leave this connection open for M4.
5. Try **B + C** or **E + F** for another outcome such as a pass, withdrawal or block. Both sides see the same closure message. Reporting remains available. To inspect or withdraw private settings, use **About me** → **Meeting preferences**.

The demo uses the actual local clock. Request fresh checks after 24 hours, or earlier if either member’s seven-day readiness expires. Reconfirm expired readiness on Home first. A release consumes one of five batch places and both members’ turns even after closure. Restarting never refills the batch. For a repeatable fresh run use `pnpm test:e2e` against the isolated test fixtures. To return to the ordinary invitation demo, stop both processes and follow **Start** above.

## Try M4 with a connection

Keep `pnpm dev:pool` running. Use A and D from the walkthrough above. Each can return through **Home** → **Open connection**. Separate browser profiles let you see both sides. Use fictional information for every step.

1. **Chat.** As A, choose **Use as a draft**. Edit the question before pressing **Send**. Reply as D. The worker delivers locally. Unsent drafts stay in the current page and can be lost when it closes or goes offline. Neither side sees read receipts.
2. **Plan.** Both members choose **Choose times and places**, then **Central DC** and at least one identical time. Save. Try giving each a different extra day. Only shared options appear for planning. Suggest a fictional public place from one side, then agree or decline from the other. Try **Reschedule** or **Cancel plan**. For a reminder, allow local alerts under **About me** and check the reminder on your agreed plan.
3. **Private check-in.** First choose whether you met. To try the feedback path, choose **Yes, we met** and today’s DC date for a fictional meeting. Answer the second question and type “The place was loud.” Inspect the proposed change. Try **Keep**, **Edit** and **Forget**. **About me** also lets you manage an approved venue preference. Check D’s view. No feedback, automatic reply or second plan appears there.
4. **Pause or close.** Under **About me**, pause search. The conversation stays available. Closing it frees both members. Returning to setup still requires a new readiness decision before searching. Private check-ins and connection reports remain available through **Help** after closure.
5. **Safety.** Try **Block** and then **Safety Center** → **Your connections** → **Report**. Choose a concern and **Show messages**, select only relevant examples and save. Reporting from an open chat also offers **Block now**. Sign in as **Staff · safety** and open the assigned case. Only the selected messages are copied into the report. Case access is recorded. No human responder monitors this demo.

You can repeat the automated walkthroughs on clean test fixtures with `pnpm test:e2e tests/browser/contact.spec.ts tests/browser/meetings.spec.ts`. No invitation, push message, venue booking, location tracking or external safety report is sent.

## Try M5 with fictional staff

1. From **Try another local account**, open **Staff · support**. Inspect the aggregate metrics, simulated allowance and deletion checks. Small samples may be withheld. To see the full A–J arithmetic without manufacturing member events in this database, run `pnpm benchmark:metrics`.
2. Use **Manage responder coverage**, clear the backup, then **Save coverage**. New admissions, offers, plan changes and outgoing messages stop. Pending offers close and queued outreach is suppressed permanently. Only run this on a disposable rehearsal where that is intended. Members can still block, report, check in and delete.
3. File a fictional safety report in a separate member session. In **Staff · safety** open the assigned case and escalate, acknowledge and resolve it. The reporter can appeal from **Safety Center**. A responder can review that appeal. Check both responders and save, then explicitly **Restore service** once no urgent cases remain.
4. Use **Refresh checks** to inspect completed erasure receipts. The worker verifies local removal and five simulated processors. **Record a simulated cost** consumes fictional cents permanently in this database. The shared ceiling is $180 and actual provider spend is $0. Use the automated suites for the exhaustion and shutdown drills if you want to preserve your demo.

## Try M6 with a fresh invitation

1. After the basic checks and consent, choose **Try the short form** for a separate comparison. Select commitment and weeknights. Leave travel for later. **Save and continue** opens the text interview with two topics covered. The usual **Start typing** and **Talk** paths are still available.
2. Enter “I run on Saturdays. On Sundays I work. Keep ROUTE-X private.” Skip Boundaries. Check the weeknight follow-up, open the topic list and revisit the skipped item. Pause and resume. Only active time counts. You may finish early. Extra depth requires a separate choice.
3. Enter “I can travel 20 minutes.” Finish and tap a summary line to check the source. Change the travel limit to 30 minutes. On Running, approve only “I enjoy weekend runs” and confirm. Open **Preview introduction**. The exact day, travel limit, route and private report stay outside the preview.
4. Open **Photos and verification**. Look at the illustrated solo example. Add a fictional portrait, start the simulated checks, request an appeal and return Home. The photo hold and optional reflection have separate next actions.
5. In the pool demo, open **Staff · support** and expand **Weekly service review**. Compare the full ready pool with the subset modeled using staffing capacity. **Service costs and staff time** shows daily totals and outcome denominators. The **Provider allowance** separates committed and accrued amounts. Use the [isolated exercises](resources/docs/validation/m6/README.md) to rehearse the $162 hold and $180 ceiling.

## Try M7

1. Finish a fictional interview with “I run on Saturdays. I can travel 20 minutes.” Confirm Running and allow the exact weekend wording. Select **See approved uses** or tap the orange orb and choose **Who can see what?**. Stop sharing, reload and open **Preview introduction**. Only the sharing choice changes. Visit a source to edit it or grant a use again.
2. As **Staff · reviewer**, open **Extended waits** when a member reaches 14 days and is still ready. Record a personal check with a DC date you can cover, or leave the next date unknown. The member’s Home shows the result. A review leaves search criteria unchanged and sends no offer.
3. In **Private check-in**, enter a fictional first meeting. From the following DC day, choose **Add second date check-in**. The other person cannot see your answer. Edit it or use **Forget second date**. First-date feedback remains separate.
4. In **Staff · support**, open **Pilot feasibility**. Compare 14-day outcomes with actual second dates across all batches. Run `pnpm benchmark:metrics` for the five-batch example. The [isolated browser journeys](resources/docs/validation/m7/README.md#reproduce-the-fixtures) exercise the time boundaries immediately.

## Try M8

1. Start a fresh interview and enter “I run on Saturdays. I can travel 30 minutes.” Finish early. In the review, open **Review essentials**. Choose **A committed relationship** and **Weeknights**, then **Preview answers**. Try **Revise answers**. Preview again, **Save privately** and reload. All three details should show **Matching off**. Follow a detail to see its source and decide separately about matching and sharing.
2. In a separate pool rehearsal, use the [A and D walkthrough](#try-m3-with-a-reviewer-and-two-members) to release an introduction. Before responding, open **Which of my changes did Shero check?** as A. Follow **Review travel limit**. D should see no reference to A’s correction.
3. On Home, choose **Pause search**. This closes pending offers and leaves an existing chat open. Leave both boxes empty or save either choice. An optional check-in appears only on Home for a week after three months. Try **Clear pause choices** and **Return to setup**. Search requires fresh readiness. The [isolated tests](resources/docs/validation/m8/README.md#reproduce-the-fixtures) exercise the future dates without changing the demo clock.

## Try M9

1. Start a fresh invitation and enter “I can travel 20 minutes.” Finish and go Home. **Review my details** opens the missing essentials directly. Save a goal and availability privately. Return Home to check which details still have matching off. Photos, verification and meeting preferences have their own steps. A private reflection is optional.
2. Follow a saved answer to see the original wording, when it was saved, when you confirmed it and when the source expires in DC. A new confirmation keeps the original expiry. You can correct or forget the answer at any time.
3. On a disposable [pool rehearsal](#try-m3-with-a-reviewer-and-two-members), open **Meeting preferences** as A before an introduction. Select only Saturday evening while your approved availability is weeknights. Save, then check Home. Choosing a compatible time again still requires a fresh readiness decision.
4. With an open [A and D connection](#try-m4-with-a-connection), select **Plan together** in chat. Have each member choose at least one shared time and area. Check the time and public place in the private draft, try **Change choices**, then **Suggest this plan**. Only the other member can agree to it. No booking is made.

## Try M10

1. After sending the first answer, type “I can meet on weeknights.” Tap **Pause**. The current question stays visible and your draft is hidden. **Resume** restores it in this tab. Discard it for this walkthrough. Leaving the page clears unsent text.
2. Request a reflection and finish. When it’s ready, open **My report** and try **Edit reflection**. Preview “I like a quiet start to the weekend.” Revise or cancel. Compare your matching choices and introduction preview before and after.
3. Open **Review essentials**. Fill any missing goal, availability and travel details and save privately. **Choose matching details** lets you preview and approve any subset together. Check **See approved uses**. Choosing all three leaves photos, meeting preferences and readiness as separate steps.
4. Open **Help → Safety Center**. Save a fictional scam report. Reload and use **Check my reports** to find the receipt. Reporting alone leaves your block list unchanged. The [verification guide](resources/docs/validation/m10/README.md) covers interrupted requests, case follow-up and appeal.

## Try M11

1. Start with a fresh fictional **A**. Type “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Finish, correct travel to 30 minutes and use **Review essentials** to save a committed relationship and weeknights. Allow matching for these three essentials. Leave interview wording private.
2. Go to **Check setup → Photos and verification**. Add **Park** privately and start simulated checks. A’s first capture fails. Request an appeal and reload. Try adding **Coast**, then cancel to preserve the appeal. **Retry capture** closes the appeal on success. The photo stays private. Choose **Review lead sharing → Share Park** to allow just this illustration.
3. **Return Home → Meeting preferences**. Use Woman, 30, smoking unanswered, Man, ages 28–38. Start in East DC, choose West DC and Saturday 6–8 pm. **Review preferences** flags a 35-minute fictional trip and a weekend outside the approved weeknights. Replace West with Central DC and Saturday with Monday 6–8 pm. Preview again. The answers and limits you approved earlier stay unchanged.
4. **Confirm and allow matching → Check readiness**. Review the usable time, area and travel limit. Search stays off until you confirm current intent and availability within 14 days. After confirming, check the seven-day expiry. **Pause search → Return to setup** and reload to verify a new decision is required.

Use the [M11 verification guide](resources/docs/validation/m11/README.md) for the simulator checkpoints, older-tab checks and deletion audit. Keep all inputs fictional.

## Try M12

1. Use the same fictional invitation and first answer as [M11](#try-m11). Before Finish, choose **Talk → Allow simulated voice**. Choose **Silence → Play answer**. The question stays open. Retry with Silence once more. Check the empty text field, the same question and the single saved answer.
2. Choose **Talk → Time to meet → Show partial → Mute**. Check the unsent caption. **Type instead** puts “I can meet” in the editor. Discard it. Finish and follow the rest of the M11 walkthrough through **Return to setup**.
3. While search is off, open **Review sharing choices → Preview relationship goal**. Compare the portrait sentence with the possible shared reason. Cancel once, preview again, then **Allow this wording**. Only the approved sentence and Park should be in the portrait. **Stop sharing goal → Check readiness** and reload. A fresh search decision is still required.
4. With a keyboard on Help, move to **Skip to main content** and press Enter. Tab to **Safety Center**. Open the account menu and press Escape to return focus. The [verification guide](resources/docs/validation/m12/README.md) also covers a connection loss during a voice answer and a changed sharing decision in another tab.

## Try M13

1. Follow [M12](#try-m12) with fictional A. After the first missed clip, use the keyboard to reach **Type instead** with the original question in context. Under **Show partial**, compare the unsent caption with the full sample before choosing what to send. Mute and switch to typing. Discard the draft and continue through search setup.
2. Open **Review sharing choices → Preview relationship goal**. Read the audience, the portrait sentence and the possible shared reason. Try **Cancel preview** first. Preview again, choose **Allow this wording** and open **Preview introduction**. Check that only Park and the approved sentence appear. Close, stop sharing the goal and compare the portrait again.
3. Use the [separate A–D fixture](resources/docs/validation/m13/README.md#ios-simulator) to try an expiring introduction. Follow **Review my decision**. After one private yes, the decision window remains open. At expiry, check neutral closure and the Safety Center link.

## Try M14

1. Repeat [the two missed clips and wording preview](#try-m13). Check that you can tap **Type instead**, **Cancel preview** and **Allow this wording**. Increase text size and check that the words in the illustrated introduction remain readable.
2. In the [separate A–D test](resources/docs/validation/m14/README.md#ios-simulator), choose **Review my decision** and open **Pass**. Leave without confirming. Switch to another app, then return. The review closes. Verify that no answer was sent and that the same deadline remains. If the connection fails, **Try again** reads the latest status without sending a decision.
3. Review again and choose **I’d like to meet** once. Background the app at the operator prompt, type `away` in the test terminal and return to the app. At expiry, both sides see neutral closure. Reload and find **Safety Center**. The controlled clock belongs to the test runners. The demo uses real time.

Use the [offline worksheet](resources/docs/validation/m14/device/index.html) and [moderator instructions](resources/docs/validation/m14/device/README.md) for a separate, authorized physical-device check.

## Try M15

1. Use the [reviewed A–D introduction](#try-m3-with-a-reviewer-and-two-members). Choose **Review my decision** and open **Pass**. Select **Timing**, focus **Cancel**, then rotate or narrow the window. The reason should stay selected. Cancel returns to the original Pass control without recording a decision.
2. Open **Report** at twice the usual text size. At 320 CSS pixels wide, choose **Other safety concern**. Check the full wording below the picker. Cancel and reopen. The choice should be empty.
3. Take the browser offline with that dialog open. Tab from **Try again** to **Safety Center** and reconnect. Keep the link in view, activate it and check that no report was filed.
4. In a separate fictional interview, follow [the missed voice samples](#try-m12). Switch an unsent partial caption to typing and unfold with the draft in place. Pause and resume in the same tab, then discard it. Check that only the first answer was saved.

See [M15 device setup and cleanup](resources/docs/validation/m15/README.md#device-runners). With the dedicated simulators running, use `pnpm test:rotation` for Safari and `pnpm test:fold --avd` for the Pixel 7. A separate `pnpm test:fold --fold-avd` exercises the cover and inner displays of a Pixel 9 Pro Fold emulator. The physical Samsung path requires explicit USB selection and an authorized, unlocked phone.

## Try M16

1. With fictional A, send “I run on Saturdays. On Sundays I work. I can travel 20 minutes.” Type “I can meet on weeknights.” Leave that second answer unsent.
2. Switch apps and return. The interview hides the prompt, last answer and draft. If offline, reconnect. Wait for **Your place is saved.** Choose **Resume** and check that focus and the unsent text return to the same question. **Finish** stays disabled until you send or discard.
3. Try **Pause** in the foreground. This time the prompt stays visible. Reload and resume. Check that the first answer is saved once and the editor is empty. An unsent draft lives only on its original page.
4. In two tabs with the same fictional member, pause a draft in the first tab. In the second, resume and skip the question. Return to the first and resume. You can read or copy the earlier text. **Discard draft** returns you to the current question without sending that text.

Run `pnpm test:rotation` on the dedicated iPhone Simulator and `pnpm test:fold --recovery-avd` on the dedicated Pixel 7. For a separate screen-lock check, enable Swipe on the credential-free Pixel 7 emulator, run `pnpm test:lock` and restore its original setting. The [M16 device instructions](resources/docs/validation/m16/README.md#device-runs) cover the separate Samsung screen tests, a hand-operated unfold and a restart of the temporary host.

## Try M17

1. Run `pnpm db:migrate`. Start the [fictional pool](#try-m3-with-a-reviewer-and-two-members) with `pnpm dev:pool`. Use an available A and D before asking for intent. Do not reset an existing pool to follow this example.
2. As A, open **About me → What Shero remembers**. Find **Travel limit**, leave **Use for matching** checked, select **Make this a requirement**, then **End dates → 7 days**. Check what will stop. Save permissions and reload. Sharing is unavailable for the private travel limit. For **Running**, try different dates for matching and sharing.
3. Have the reviewer request intent for A and D. Confirm from both accounts and approve both current cards as the reviewer. As A open **Why this introduction?** and **My matching checks**. Follow **View travel limit source**. In D’s view, verify that A’s 30-minute limit is absent.
4. Try **Stop using for matching** on A’s limit. Check both cards again. A must resolve the missing permission before continuing. For the midnight expiry without a real-time wait, run `pnpm test tests/permission-expiry.test.ts tests/explanation.test.ts` against a disposable local PostgreSQL cluster.

[Device commands and results](resources/docs/validation/m17/README.md) · [M17 screenshots](resources/docs/validation/m17/index.html) · [Capability inventory](resources/docs/Shero_Capabilities.xlsx)

## Try M18

1. Follow [the pool setup](#try-m3-with-a-reviewer-and-two-members) with `pnpm dev:pool`. Use `pnpm db:migrate` for the ordinary development database. The pool launcher migrates its own database. Existing demos keep their progress.
2. Open **Staff · reviewer → DC pool**. On a fresh pool, five eligible pairings allow six of seven people to meet at once. Expand **How coverage is counted** for the median, people with no options, waits, intent confirmations and remaining capacity. Nothing is released by opening the queue.
3. In a separate session try **About me → Meeting preferences → Last available date (optional)**. Preview a date that includes at least one selected meeting time, then confirm and reload. Dates use Washington, DC time. Leave the field blank for a weekly schedule. If the last time passes, review the choices before looking again.
4. For a repeatable change from six to four eligible people, a one-pair staff limit and withdrawal before delivery, use the [isolated M18 tests](resources/docs/validation/m18/README.md). These use a fixed test clock and leave the demo intact.

[M18 screenshots](resources/docs/validation/m18/index.html) · [Results](resources/docs/validation/m18/verification.txt) · [Capability inventory](resources/docs/Shero_Capabilities.xlsx)

## Try M19

Use fictional accounts only. If upgrading, run `pnpm db:migrate` against the demo you use and restart the web app and worker. Sessions from before migration 037 need a fresh sign-in. For every staff role, choose **Open session** and then **Confirm staff access** within two minutes. This simulates a second device in the same browser. Anyone with local access can select these accounts.

1. In a fresh demo, finish A’s interview, open **Photos and verification**, add **Park** and choose **Start simulated checks**. Only the photo fails. Choose **Request an appeal**. The account and adult results stay visible while introductions wait.
2. In a separate browser profile, sign in as **Staff · safety**. Choose **Check assigned appeals**, then **Ask for a new capture** and **Confirm decision**. Return to A, choose **Check appeal status** and **Retry capture**. The photo stays private. Search still needs a separate decision.
3. Use the [M19 test instructions](resources/docs/validation/m19/README.md#repeat-locally) to rehearse a revoked session, a coverage stop, backup response, appeal and restart. The automated runs use separate test databases. Changing coverage in a shared demo closes pending offers and cancels queued outreach.

[Compare the four screens](resources/docs/validation/m19/index.html) · [Verification output](resources/docs/validation/m19/verification.txt) · [Development order](resources/docs/BUILD_STATUS.md#m19-development-order)

## Try M20

Use a fresh fictional account with the report worker running. On an existing database, apply migrations 040 and 041 and restart both processes. Existing short reports stay intact. Start a new interview on an unused account to try the ten sections.

1. Choose **Start typing**. Send each of these as its own answer.

   > I run on Saturdays. I want commitment. I like planning ahead. Smoking is a dealbreaker. Over coffee I asked what mattered most. I feel understood when someone listens. I followed up after our walk. I booked a table a week ahead.

   > I enjoyed an unplanned picnic. I want us to take turns planning dates. I am still deciding how often to meet.

2. Select **Prepare a private reflection** and **Finish**. In the review, find **Boundary**, select **Make this a requirement** and **Confirm**. Leave matching and sharing off. This keeps search paused. The report refreshes when the requirement is confirmed.
3. Open **My report** and **Explore my report**. Under **Your potential blind spots**, choose **See my words** to check both answers. **Correct the source** goes to the matching review entry.
4. In **Your story**, try **Edit this passage** with “I enjoy quiet mornings together.” Preview it, confirm, return Home and reopen it. Remove the passage and check that the original answer is still in the review.
5. For a sparse example use another account with just “I run on Saturdays.” Nine sections stay open. Try **Skip**. Leaving the report off at Finish still gives you the full review.

The local writer recognizes a limited set of examples. Use the [verification guide](resources/docs/validation/m20/README.md) to reproduce a stalled job, a correction during generation, or an expired source. [Compare the screens](resources/docs/validation/m20/index.html).

## Try M21

Start a fresh fictional interview. You can finish entirely by typing. **Talk** opens a consent dialog for generated samples. No microphone, uploaded recording or live speech service is involved.

1. Choose **Talk**, then **Allow simulated voice**. Select **Mic denied** and **Play answer**. The first question stays open for typing.
2. Return to **Talk**. With **Relationship goal** selected, choose **Show partial**. **Type instead** keeps the partial words. **Edit full sample** opens the entire sentence as an unsent draft.
3. Change it to “I want commitment.” Pause, then resume on this page and send. Shero asks about a weekend. Choose **Talk**, **Show partial** and **I’m done** to submit the weekend answer. Finish with the reflection unchecked. Check the two saved answers in review.
4. For a longer example on another account, play **Relationship goal**, **A conversation over coffee**, **An unplanned picnic**, **A boundary** and **Travel time**. Select **Start listening** before each new sample. At review, try correcting one fact. Matching and sharing are separate choices.

Unsent text stays on this page only. Reloading or closing it clears the draft. See the [M21 checks](resources/docs/validation/m21/README.md) and [device screenshots](resources/docs/validation/m21/index.html).

## Try M22

Use only the fictional staff accounts under **Try another local account** at [/join](http://127.0.0.1:3210/join). Confirm simulated staff access each time. Sign out between roles or use separate browser profiles.

1. As **support**, open **Batch settings**. Preview a three-pair limit and save. Open **Change history** to compare the saved limit with the previous one. A rollback keeps the current reviewer, staff access, shifts and any service stop.
2. Under **Responder shifts**, schedule the primary for eight hours starting now. Check the backup too. **Staff access** sets an expiry or revokes access. Losing coverage pauses outreach. Restoring coverage still requires **Restore service**.
3. Use a fictional member to report impersonation through the Safety Center. As **safety**, open the case, note the deadline and choose **Offer handoff**. As **backup**, check the pending deadline before choosing **Accept handoff**. Open the transferred report. The primary can no longer read it. A separate **Acknowledge** records a response.
4. In the [synthetic pool](#try-m18), assign Reviewer 2 from **Batch settings**. Sign in as **reviewer2** to inspect the queue. **Resolve hold** requires another eligibility check. A new review requires fresh intent from both members before a separate approval.

[Verification](resources/docs/validation/m22/README.md) · [Four-screen gallery](resources/docs/validation/m22/index.html)

## Try M23

Use fictional accounts only. Open [/join](http://127.0.0.1:3210/join) in a private browser window. These steps sign other test sessions out.

1. Choose **Recover account**, Member A and **Request recovery link**. Open the simulated link and confirm. Only the fictional inbox is used. **Request human review** instead leaves the visitor signed out. In another browser profile, support can acknowledge the request without granting access.
2. Open **About me → Sign-in and devices**. Sign in as A in another browser profile. On the first device, choose **Sign out device** and confirm. Check the second profile on reload. To keep only this session, choose **Sign out other devices**.
3. Choose **Change phone** or **Change email**. Confirm the existing contact and verify the replacement within ten minutes. Review the masked contact and simulated notices. The demo accepts no personal contact details.
4. From **Sign-in history**, use **Report unfamiliar activity** and confirm. The assigned fictional safety responder sees only the category. Support sees no safety evidence.

[Simulator gallery](resources/docs/validation/m23/index.html) · [Verification](resources/docs/validation/m23/README.md)

## Try M24

Open **About me → Privacy controls** as fictional A. Preview the change, cancel once, then turn on incognito. In the [pool rehearsal](#try-m3-with-a-reviewer-and-two-members), ask for a review of A and D. Reopen Privacy controls to preview and approve this audience. The reviewer still needs both intent checks before releasing a card. Inspect disclosure history after D receives it.

Choose **Download my data**, verify as A and request a copy. Run the worker, then verify as A again on the same login within ten minutes. The one-use copy contains eligible choices only. Keep fictional files on a private device.

Choose **Privacy requests → Correct a profile detail**. From a separate support session, start review and return instructions. Check the response as A. Only A can confirm a change.

[Simulator gallery](resources/docs/validation/m24/index.html) · [Verification](resources/docs/validation/m24/README.md)

## Mobile acceptance

[M16 gallery](resources/docs/validation/m16/index.html) · [M16 verification](resources/docs/validation/m16/README.md) · [M15 gallery](resources/docs/validation/m15/index.html) · [M15 verification](resources/docs/validation/m15/README.md) · [M14 gallery](resources/docs/validation/m14/index.html) · [M14 verification](resources/docs/validation/m14/README.md) · [M13 gallery](resources/docs/validation/m13/index.html) · [M13 verification and TalkBack](resources/docs/validation/m13/README.md) · [M12 iOS and Android gallery](resources/docs/validation/m12/index.html) · [M12 verification](resources/docs/validation/m12/README.md) · [M11 iOS and Android gallery](resources/docs/validation/m11/index.html) · [M11 verification](resources/docs/validation/m11/README.md) · [M10 iOS and Android gallery](resources/docs/validation/m10/index.html) · [M10 verification](resources/docs/validation/m10/README.md) · [M9 iOS and Android gallery](resources/docs/validation/m9/index.html) · [M9 verification](resources/docs/validation/m9/README.md) · [M8 iOS and Android gallery](resources/docs/validation/m8/index.html) · [M8 verification](resources/docs/validation/m8/README.md) · [M7 iOS and Android gallery](resources/docs/validation/m7/index.html) · [M7 verification](resources/docs/validation/m7/README.md) · [M6 gallery](resources/docs/validation/m6/index.html) · [Moderator scorecard](resources/docs/validation/m6/moderated/index.html) · [Earlier Safari session fix](resources/docs/validation/m5/session-retest/README.md) · [Earlier runs and limitations](resources/docs/validation/m5/README.md)

Shero is mobile web. The paired automated run uses Android Emulator’s system WebView and a separate Playwright WebKit session on macOS with an iPhone touch profile. The guided iOS run uses Safari in Apple Simulator. Both are engineering checks. [Human acceptance](resources/docs/validation/m5/acceptance/human.md) is separate.

### Android Emulator

On an Apple Silicon Mac with Android Studio, the Android SDK tools, platform and Google APIs ARM64 image for API 36, and build tools 36.0.0 installed, start a dedicated emulator. Leave the emulator running in this terminal. Skip creation if this AVD already exists.

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$JAVA_HOME/bin:$PATH"
echo no | avdmanager create avd -n Shero_UAT_API36 -k 'system-images;android-36;google_apis;arm64-v8a' -d pixel_7
emulator -avd Shero_UAT_API36 -port 5584 -no-boot-anim -no-snapshot -no-audio -no-metrics -gpu auto
```

Use the docked software keyboard on the test emulator. If Gboard shows a stylus toolbar, turn off **Write in text fields** on that emulator. The runner checks that the keyboard reduces the visible area, then taps **Send answer** with the draft still focused. It also checks the size and spacing of **Revise** and **Cancel** and exercises both actions. The Pixel 7 run tests twelve native taps on the availability options before saving, checks the source dates and follows a private plan through mutual agreement. M10 adds a pause with an unsent draft, private reflection editing, separate matching decisions and a safety receipt after reload. M11 continues from the same invitation through photo retry, separate sharing, two meeting conflicts, readiness and pause. M12 checks two missed clips, an editable caption and separate permission for a shared reason. M13 adds before-and-after portrait checks and one private yes at the 48-hour boundary. The Android runner checks named controls in the WebView accessibility tree. M14 leaves the Android activity twice during that offer. The paired desktop WebKit check simulates visibility changes. Run the [guided TalkBack exercise](resources/docs/validation/m14/README.md#android-talkback) separately on this emulator.

In a second terminal, after boot and with PostgreSQL running, execute the following from the repository root. The installer checks the dedicated AVD name, uses a local debug signing key under `~/.android` and writes the APK under `.local`. Do not distribute this test host. Its WebView is inspectable and limited to the loopback test or demo origin.

```sh
pnpm exec playwright install webkit
bash tests/android/install.sh
pnpm test:mobile
```

The runner uses a separate marked database, saves screenshots and a receipt in `.local/mobile` and stops its test services. For hands-on exploration after starting `pnpm dev:pool`, run the following in the terminal with the SDK on PATH.

```sh
adb -s emulator-5584 reverse tcp:3210 tcp:3210
adb -s emulator-5584 shell am start -S -W -n local.shero.uat/.Rehearsal --ez demo true
```

### iOS Simulator

Select a full Xcode installation with an iOS runtime. Create one dedicated iPhone called **Shero UAT** in Device Hub or Xcode’s Devices and Simulators window. With PostgreSQL running, run `pnpm test:ios` from an interactive terminal. The runner boots that phone and opens Safari. On Xcode 27.3, select it in Device Hub.

Follow the [52 guided checkpoints](resources/docs/validation/m14/README.md#ios-simulator). Focus the answer field, then choose **Device → Keyboard → Toggle Software Keyboard** to show the keyboard. Check that Send is clear of the toolbar without a swipe or refocus. Open the progress panel after sending and verify the saved topics. Pause with a second draft, resume and discard the draft. Try [two missed clips and a muted caption](#try-m12) before finishing. Once the reflection is ready, background Safari and return. To reproduce the session check, visit the running demo on port 3210 in a second tab. Return to the test review on 33215, wait at least 12 seconds and reload. Stop if asked to sign in again. Try a private reflection edit and cancel it. For the travel correction, try **Revise** and **Cancel** before confirming a fresh preview. Check the approved wording. Close the preview, scroll to the orange orb and check **Who can see what?**. Stop sharing, reload and verify the empty preview. Check the photo example. On Home, verify the missing answers and use **Review my details** to open essentials. Check for blank choices, preview, revise and save privately. After reload, verify matching stays off and follow **Time to meet** to check the source dates. Choose the three matching details, preview and save. Verify the result after reload. Complete the [M11 setup exercise](#try-m11), review and withdraw the shared wording, then continue with incident handling, finding the safety receipt after reload and deletion. After the deletion audit, the runner creates a separate reviewed offer. Start as the new fictional A and follow [M14](#try-m14) for the interrupted Pass, private yes and expiry while away. Type `pass` only after verifying each screen with just the fictional test visible. The runner checks application or database state, captures each screen and writes `.local/ios/<run>/run.json` only after all 52 checks. It also writes `postcheck.json` with the counts remaining after deletion.

## Verify and stop

```sh
pnpm exec playwright install chromium --only-shell
pnpm exec playwright install webkit
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm test:acceptance
pnpm benchmark:finish
pnpm benchmark:modes
pnpm benchmark:pool
pnpm benchmark:metrics
pnpm drill:restore
```

Tests require PostgreSQL. They create separate marked databases named `shero_test_unit`, `shero_test_e2e`, `shero_test_benchmark`, `shero_test_modes`, `shero_test_restore`, `shero_test_mobile`, `shero_test_rotation`, `shero_test_fold` and `shero_test_ios` and reset only the marked fixtures. Browser services bind to 127.0.0.1 on 33212 through 33218. Run one copy of each suite at a time. Finish writes real elapsed durations to `.local/benchmark.json`. Modes writes scripted clock and recovery checks to `.local/modes.json`. Pool reproduces the guide’s 600 synthetic graphs in `.local/pool.json`. The browser suite saves fictional screenshots under `.local/inspection` and an axe and keyboard report in `.local/accessibility.json`. The restore drill creates an isolated PostgreSQL template copy of its marked test database, replays a newer deletion ledger twice and removes the temporary copy. Results go to `.local/restore.json` and `.local/metrics.json` holds the separate arithmetic checks.

`pnpm test:acceptance` runs [six automated WebKit checkpoints and the Chromium contrast check](resources/docs/validation/m5/session-retest/README.md) sequentially on 33212 using `shero_test_uatwk` and `shero_test_contrast`. The WebKit runner also uses 33216 to check two members in separate tabs of the same browser. Let the main browser suite finish first. Apple Simulator and the human protocol are separate checks.

With the local web app running on port 3210, `pnpm smoke:local` checks fresh reviewer sign-in and sign-out at four widths. It leaves pair decisions untouched.

Press Ctrl-C in each running terminal, then `docker compose stop db`. To remove this project's containers and network while retaining the database, run `docker compose down` without volume removal. No reset command targets development. Migrations are forward-only and transactional. Keep the volume and use a fresh isolated database for rollback rehearsals.

See the [build evidence](resources/docs/BUILD_STATUS.md) and [handoff](resources/docs/Shero_Coding_Agent_Handoff.md) for coverage and remaining work.
