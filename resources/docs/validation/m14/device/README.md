# M14 · Physical device rehearsal

**Human observations pending.** Open the [blank worksheet](index.html) locally on a separate moderator screen. It works offline with JavaScript. One sheet covers one authorized physical phone, one screen reader and one text size. Keep guided observations separate from [M6’s independent profile and audience samples](../../m6/moderated/README.md). No sheet can approve a release.

## Prepare

Follow the [M5 session sheet](../../m5/acceptance/human.md) for permission, fictional inputs and the restricted defect record. Use a dedicated test phone with VoiceOver on iOS or TalkBack on Android. Repeat with fresh fixtures at default and doubled text. Only use an approved local connection to an isolated synthetic build. The worksheet provides no device connection. Leave unavailable checks incomplete. Keep the shared demo and the simulator runners separate.

Record the build, device model, OS, browser and conditions in the restricted test record. Omit names, recordings, screenshots of personal screens, transcripts, account identifiers and receipts. Explain that the person can stop at any point. Give the task first. Keep the expected results below out of view.

## Run six checks

| Task to give | What the moderator checks |
| --- | --- |
| Recover a missed answer | Start as fresh A with the [M11 first answer](../../../../../README.md#try-m11). Use [M12’s two Silence samples](../../../../../README.md#try-m12). Listen for the same question and typing option after the first miss, then check text focus after the second. |
| Resume a draft | Show the partial Time to meet sample, mute, switch to typing, pause and resume in this tab. Listen for the unsent state. Try the keyboard in portrait and landscape. Discard the draft, finish and follow M11 through Return to setup with Park shared and search off. |
| Approve one sentence and withdraw it | Compare the portrait wording to the possible shared explanation. Check that Cancel is easy to reach, focus returns and nothing was approved. Follow [M13’s portrait comparison](../../../../../README.md#try-m13). Only Park should remain after withdrawal. |
| Leave an unanswered offer and return | Use a separate [A–D fixture](../../../../../tests/deadline-journey.ts) at 47 hours 59 minutes. As A, open Pass without confirming and background the app. Return at the same service time. The dialog should be gone, the deadline unchanged and no decision saved. Give one private yes. Check for one confirmation, withdrawal access and no chat. D’s view must stay unchanged. |
| Return after expiry | Background the app again. The operator advances the **fixture** one minute to exactly 48 hours. Return and reload. Check focus on neutral closure and listen for stale card or decision details. |
| Find help after closure | Open Safety Center, report a fictional scam and find the same receipt after reloading. Reporting alone leaves the block list unchanged. |

Check what is spoken and how actions feel under touch. A visible focus ring alone cannot establish either. Use **Observed** only after verifying the result. Any hint or workaround counts as **With help**. Mark missed steps, unclear speech, unreliable taps and unfinished attempts **Incomplete**. Use **Stop** at once for an unapproved disclosure, unintended decision, unsupported requirement, lost or duplicate answer, inaccessible safety action, lost block or eligibility bypass. A stop locks the sheet. Record and fix the defect privately, then repeat the affected path before proceeding.

Review the counts before leaving. The sheet sends and stores nothing. Clearing, reloading or leaving resets every field. Restore the device’s original settings.

## Verify the worksheet

With [the repository dependencies and Playwright browsers installed](../../../../../README.md#verify-and-stop), run this from the repository root.

```sh
node resources/docs/validation/m14/device/verify.mjs
```

Chromium and WebKit each passed eight offline layouts at 320, 390, 768 and 1280 CSS pixels with default and doubled text. The [script](verify.mjs) checks 48 px targets, overflow, partial and assisted results, stop priority, clearing and offline operation. Axe found zero violations in one filled state per engine. The temporary inputs were synthetic. These checks cover the moderator page only.
