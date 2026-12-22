# Developer assignment — Shero private review and exact sharing preview

> Historical S04 assignment. The implementation has since been [verified locally](../validation/s04-follow-up/README.md). See the [current design brief](README.md#one-place-to-ask-shero) for the assistant direction.

Implement S04 on the real mobile web app in the J03 → J04 handoff. The owner chose an editorial refinement of Shero’s existing identity and wants private review and exact sharing preview first. Deliver working code, tests and phone screenshots. Keep this change separate from M24 (FG-03) account privacy requests. Finish that assignment and its handback under its existing instructions, then proceed with this one. Do not mix this work into the M24 commit or push.

## Start here

Work from the Shero repository root. Check the current working tree and preserve concurrent work.

1. Run through resources/docs/mobile-design/index.html#review in a browser. Inspect resources/docs/mobile-design/permissions.png and the first phone in preview.png at full size. Compare with resources/docs/validation/m21/mobile/android-review.png.
2. Read the first implementation section and design context in resources/docs/mobile-design/README.md. Check the latest experience spec S04, customer journey J04, P0-02 and P0-05 acceptance cases, BUILD_STATUS.md and the coding handoff. Reconcile with the current app and server contracts.
3. Start with a failing browser test for the missing interaction. Use two fictional members, deterministic providers and isolated test data. Run the app locally and implement the complete slice. Keep enrollment closed. No deployment, live providers, real photos, real member data or paid work.

## Build the member experience

- Keep /review and existing entry points including #sharing, #fact-…, #correct, #memory and #permissions. Finish must open editable review immediately even if optional reflection is unavailable. Preserve skipped, uncertain, conflicting, expired, empty and returning-member states.
- Make “What I heard” the primary heading. Put “Only you” and “View portrait” within immediate reach. Lead with the next unresolved essential unless a deep link selects a detail. For multiple facts, keep a short navigable index. Give the active fact the reading space. Keep photos, communities, approved uses and reflection available below the immediate decision.
- Place the labeled source and correction action next to two independent rows, “Matching” and “In my portrait”. Show the saved status, strength and relevant end date. For a suggested line show “Suggested wording · Not shared” and the exact permitted text. A new suggestion starts with both uses off. Keep separate end dates, requirement warnings, correct, forget and purpose-specific withdrawal.
- The dark “Preview exact wording” button opens a read-only “Before you share” view. Explain who may see the wording, show the exact portrait sentence and any eligible conditional shared reason or difference, and explain any pending-offer consequence. Keep “Cancel” and “Allow this wording” together. Only explicit confirmation writes. Opening, closing, scrolling, browser Back and changing the selected detail must never grant permission.
- After a confirmed save, return to the same detail, restore focus, announce one accurate result and refresh affected views. Example copy is “Wording approved. Matching is still off.” Never claim an unconfirmed save.

## Preserve the permission model

Start in apps/web/app/review.tsx, review-summary.tsx, reason-review.tsx, memory.tsx and audience.tsx. Reuse the existing correction, currentness, portrait and sharing logic. Scope styling to these member views. Treat study.js as a visual reference only.

- Check packages/db/interview.ts and packages/domain/interview.ts. The general me/profile/confirm path supports eligible portrait-only approval with matching off. Preserve unrelated choices and dates. For an already confirmed matching fact eligible under packages/domain/reasons.ts, use me/profile/sharing for its exact wording without renewing matching or reconfirming the fact. There is no third reason permission. If enabling matching on an already shared fact would make it eligible for a reason, preview that consequence before confirmation.
- Support all four combinations. Both off keeps the line private. Matching alone allows private use. Sharing alone permits only the approved portrait line. Both on allow a potential joint reason only after the other member independently qualifies and the pair passes current checks. Never invent wording or turn matching on for convenience.
- “View portrait” must render the current me/profile/portrait response from packages/db/portrait.ts. Never derive it from the private recap or audience summary. A specific offer uses its authorized own_card. Keep private matching checks separate. Preserve the server’s revision, expiry and permission checks, including expiry without a revision change. On stale state hide the old preview. On an uncertain write, reconcile with current server state once. Never auto-resubmit disclosure.

## Visual and interaction target

Retain the lowercase orbital wordmark, warm paper #FAF7F2, ink #191714 and dark action #22201D. Use the restrained pine source treatment, italic quoted source, serif hierarchy, clean dividers and generous spacing shown in the design. Try the existing app fonts first. Keep the simulation banner, Help, Safety and current navigation operable. Leave global typography, navigation redesign and other screens for later. Preserve 44 px general targets and 52 px protected actions with 12 px separation, safe areas, native controls, visible focus, reduced motion and 200% text. Never rely on color alone.

## Prove the result

1. Use “I run on Saturdays.” Preview “I enjoy weekend runs” with both uses off. Cancel and prove zero writes. Approve wording only. Confirm that matching remains off and the portrait contains only approved content. Enable matching separately, inspect the conditional reason, then revoke each purpose independently. Test all four combinations in both orders.
2. Correct travel from 30 to 20 minutes. The old limit stops applying. Require fresh matching confirmation and keep travel out of the portrait. Verify the later private check. Confirm that an unshared photo, raw quote, exact day, route, travel limit and private reflection never reach the other member’s response, DOM or accessible names. Use an independent valid shared reason to keep the test pair eligible when necessary.
3. Exercise a stale second tab, a change or expiry during preview, double tap, interrupted save, return from background and revocation during an open introduction. Show that stale actions cannot restore withdrawn content. Test with the report worker stopped.
4. Run the related app suites in Chromium and WebKit. Include audience, reason-review, sharing-access, memory, matching-choices, preference-review, source-dates, expired-requirement, touch-comfort, proposal-resume and proposals, plus the new cases. Use the focused commands in the design README and the current project checks. Preserve behavioral assertions when updating accessible labels.
5. Inspect 320 × 568, 320 × 667, 390 × 844, 412 × 915, landscape, enlarged text and fold-width reflow. Verify Cancel and Allow remain reachable above browser controls. Capture before and after on the available iOS simulator and Android emulator. Distinguish emulation from physical-device testing.

Return a short implementation summary, exact changed files, a link to local before/after screenshots, results for each permission combination and stale-preview recovery, commands run, failures or remaining gaps, and any deliberate differences from the design. Keep the scope to S04 and necessary integration tests. The remaining seven concepts are backlog.
