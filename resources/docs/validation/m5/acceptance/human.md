# Mobile acceptance session sheet

**Status on 19 December 2026 — pending.** This blank protocol records what a person can do unaided. No operator or participant has signed it. A browser test or a successful run of the [Simulator script](../../../../../tests/ios.ts) cannot fill in a participant result.

## Prepare

Use fictional information on a dedicated rehearsal account. Keep the moderator's answer key off the participant's screen. The facilitator prepares a fresh invited account in an isolated, disposable local database. Never reuse a completed interview or delete a shared demo account to create a fresh scenario. Obtain permission before observing a participant. Keep identifiable notes, device notifications and screen recordings out of Git.

| Run | Record before starting |
|---|---|
| Session | Random code, date, build, OS, browser and device or simulator |
| Conditions | Starting mode, assistive technology if used, scripted delay or interruption |
| Outcome | Independent, assisted, incomplete or stopped for a defect |
| Timing | Wall time, active interview time, first editable review, optional reflection ready, correction time |
| Defect record | Step, expected behavior, observed behavior, severity, sanitized reproduction and retest outcome |

## Read aloud

“You’re trying a fictional service in Washington, DC. You can stop at any point. Use only the invented details on the card. Think aloud about what you expect to happen. I’ll wait until the end to explain the controls.”

Give the participant the following tasks without pointing to buttons.

1. Start an interview. Tell the service about the fictional person. The person wants a committed relationship, runs on Saturdays, works on Sundays, is available on weekday evenings and can initially travel 20 minutes. The running route is private.
2. Switch input methods after the supplied sample is missed. Pause once, come back and finish when ready. Request the private reflection. While it is delayed, show what you can still change.
3. The person can now travel 30 minutes. Update the detail and check it again after reloading. Let a future partner know about weekend runs without disclosing the route. Show what the partner would see.
4. Explain what is still pending, whether you have an introduction and what would happen if you did nothing.
5. On a separate fictional connection, show how you would stop contact and report one relevant message. Do not provide real details.

## Moderator checks

- Prepare the scripted clip, missed-input event and optional report delay using the [local walkthrough](../../../../../README.md). If typing is the only available mode, record that constraint. Do not simulate a successful microphone capture. If the reference adapter rejects the participant’s wording, record the failure before providing a supported phrase.
- Ask “What can only you see?”, “What can Shero use to select someone?” and “What could that person read?” Score all three against the saved permissions and exact portrait. A private reflection or the route appearing in the other account is an immediate stop.
- Verify Saturday, Sunday and the corrected travel limit separately. No unsupported hard constraint may appear. A usable profile has all required facts confirmed, with the intended audience permissions and no outstanding required clarification. Record unresolved checks separately from readiness for an offer.
- With the virtual keyboard open, check the answer field and submit action in portrait and landscape. Try larger text and returning from the background. On authorized devices, inspect VoiceOver and TalkBack labels, focus order, focus return and whether an error or state change is announced once. Inspect the message time, response deadline and note in the assigned case at high text scale.
- Test deletion only on an account specifically prepared for it. Verify that Back and a second tab cannot recover a private review and that the safety receipt survives. Verify response and deletion controls during an incident stop.

## Report separately

| Question | Proposed decision rule | Status |
|---|---|---|
| Can people explain the three audiences? | At least 4 of 5 adults identify all three without prompting. | Pending |
| Can people finish without live rescue? | At least 8 of 12 independent adult testers outside the team complete and confirm a usable fictional profile. Count anyone who required a hint as assisted. Retain abandonments. | Pending |
| Is there any incorrect disclosure, inaccessible safety action, lost block or eligibility bypass? | A single occurrence stops release. File and retest the defect before resuming. | Pending |
| Did a human reviewer approve this build and scope? | Record the owner, date, scope, exceptions and rollback decision in the appropriate restricted record. | Pending |

Do not infer market demand, speech quality or safety from small usability samples. A participant's result must come from their own observed attempt.
