# Repeating a travel limit and correcting uncertain speech

**23 December 2026 · J04 · Build `AxhIZpoPkzEON3x9tevXF`** · [Gallery](index.html) · [Test results](checks.txt) · [Workbook checks](workbook.txt) · [Application hashes](app.sha256) · [All changed sources](sources.sha256)

The fictional member has a private 45-minute commute and a separate 30-minute date limit enabled for matching. The old editor treated a repeated 30 minutes as a checked correction. Confirming it could replace the source and turn matching off.

**What changed.** Direct Review and Ask now say “Your date travel limit is already 30 minutes. Nothing changed.” The member can edit the draft or cancel. No confirmation appears. The service compares parsed values after checking the current revision, omits an identical duration from a mixed edit and stores no proposal for an entirely unchanged trip. It rejects replay or application of an old, unchanged proposal. The regression tests also check source, permission, matching strength, revision, stored preview count and selection of an omitted field.

| Check | Cover | Inner |
| --- | --- | --- |
| Generated sample and explicit trip choice | [Playback](cover/07-played.png) · [Choice](cover/08-which-trip.png) | [Playback](inner/07-played.png) · [Choice](inner/08-which-trip.png) |
| Same limit, without a save | [Played](cover/09-unchanged.png) · [Typed](cover/09b-typed.png) · [Ask](cover/15-ask-unchanged.png) | [Played](inner/09-unchanged.png) · [Typed](inner/09b-typed.png) · [Ask](inner/15-ask-unchanged.png) |
| Private 45 → 20, separate date limit preserved | [First](cover/12a-first.png) · [Settled](cover/12b-settled.png) | [First](inner/12a-first.png) · [Settled](inner/12b-settled.png) |
| Date 30 → 20, matching consequence visible | [Direct](cover/13-date-preview.png) · [Ask](cover/16-ask-twenty.png) | [Direct](inner/13-date-preview.png) · [Ask](inner/16-ask-twenty.png) |
| Uncertain transcript, retry and explicit lookup | [Local](cover/17-uncertain.png) · [Edit](cover/19-edited.png) · [Result](cover/20-corrected.png) | [Local](inner/17-uncertain.png) · [Edit](inner/19-edited.png) · [Result](inner/20-corrected.png) |

A bare duration in the commute editor prompts one trip question before a preview request. Both real changes were canceled on the phone. Service tests separately confirm a genuine 30 → 20 edit and verify matching must be reapproved. The private 45 → 20 edit leaves the date limit untouched.

## Physical device and playback

Both runs used the same local production build and a temporary app-only WebView on a Galaxy Z Fold7 SM-F966B, Android 17. Each run used a real panel, no override, 24 original frames and zero horizontal overflow. Android reported the keyboard open in the measured edits. Images include only the app. Closing and opening the device were separate sessions. We removed the temporary app and verified both USB mappings were gone after each run.

| Receipt | Checks | Viewport in CSS px | With keyboard | Cancel clearance on entry and retry | Clearance below Cancel and Ask |
| --- | --- | --- | --- | --- | --- |
| [Cover](cover/run.json) | 7/7 | 411 × 869 | 411 × 543 | 62.2 and 54.1 | 48.0 |
| [Inner](inner/run.json) | 7/7 | 749 × 750 | 749 × 428 | 46.6 and 41.2 | 33.4 |

The browser emitted trusted unmuted playing and ended events at 1,741 ms for the first generated MP3 on each panel. The second playback paused at 10 ms on the cover and 7 ms inside. It never ended or delivered another transcript. Clearing the selector preserved the typed draft. This verifies media-element playback and interruption. Speaker output, audibility, microphone input and recognition of a person were outside this test.

**Corrective retest.** An earlier build lost keyboard focus on Retry. Focus now returns to the sample selector after permission resolves unless the member moved elsewhere. The next build `gX3fnukz5Cw6tIBsVDnuo` passed the functional steps but clipped buttons on the short inner viewport. See the [original entry](prior-inner/03-keyboard.png), [retry](prior-inner/04-retry.png) and [transcript](prior-inner/19-edited.png). Both new browser tests reproduced the clipping before the fix. The corrected layout shortens the editor and spacing while retaining full controls. The phone tests check every field and button against the visual viewport, the header and four inset hit points, without scrolling for the measurement. The [comparison](index.html#comparison) identifies both builds.

## Speech recovery

For uncertain scripted input, Ask keeps the words in a local editable field. The person can retry, type instead or cancel. The app never changes a negation or guesses the intended question. Case, whitespace and punctuation changes alone do not enable Ask. A meaningful edit followed by an explicit Ask makes one eligible request. A late sample, backgrounding or withdrawal cannot send the draft.

The unchanged 41 conversation cases, 21 routing cases and 17 Direct Review cases passed. Six additional browser cases used a loopback classifier fixture with the three previously misheard texts. The results demonstrate recovery after an explicit correction. They do not improve or score the speech recognizer itself.

| Cases | Verified result |
| --- | --- |
| [D02](chromium/D02.png) | Corrected travel lookup followed by a 20-minute date preview |
| [G3-09](webkit/G3-09.png), [R01](chromium/R01.png) | Jogging visibility resolves to the current permission choices |
| [R07](webkit/R07.png), [R08](chromium/R08.png) | A 503 and an inconsistent classification fall back without private content |
| [R09](webkit/R09.png) | Withdrawal during classification wins. Sharing stays off and matching stays on. |

The first isolated application and browser runs lacked the journey guide. Restoring the tracked fixture resolved both harness errors. Final counts exclude unrelated matching research experiments. The 33 checks per browser include both viewport regressions, direct corrections, all journey examples and provider fallback. No external service was used.

## Safari investigation and remaining devices

The earlier physical iPhone 17 WebDriver request failed during session creation before navigation. The initial Web Inspector warning disappeared after the owner enabled the Safari options. The later diagnostic gave no specific reason for the refusal. During this retest there was no paired, connected physical iPhone 17 available to probe. Only the Fold7 was supplied. The S22 Ultra and physical iPhone 17 remain pending.

On this Mac, SafariDriver 27.2 also failed to find an eligible iOS simulator host with the dedicated simulator selected by name or by ID. That is a separate result. Xcode 27.3 could reach Safari through XCUITest in the dedicated iPhone 17 Pro **Simulator** running iOS 27.3. Its [four checks](ios-simulator/run.json) cover [retry](ios-simulator/retry.png), [opt-in](ios-simulator/opt-in.png), [the resulting caption](ios-simulator/played.png), [unchanged limit](ios-simulator/unchanged.png) and the final service state. This runner is simulator-only. It does not measure media events or establish why the physical driver refused the session.

The next physical diagnostic is to retry an unlocked, paired iPhone over USB with a physical-only Safari session, then verify the private test page can be reached before opening a fixture. Keep device trust, developer settings and volume unchanged. No physical iPhone, S22 Ultra, continuous hinge, TalkBack or VoiceOver pass is claimed here.

## Reproduction

Use the local test database and isolated test slots described in the project guide. The fixtures replace only test-slot data. Use a dedicated, already authorized test device for each handset command. Never run phone commands simultaneously.

```sh
pnpm build
pnpm typecheck
pnpm lint
pnpm test:workbook
SHERO_TEST_SLOT=travelall pnpm test $(rg --files-without-match 'matching-research' tests/*.test.ts | sort)
node resources/docs/ai-intelligence/suite/run.mjs --strict
node resources/docs/ai-intelligence/routing/run.mjs
node resources/docs/ai-intelligence/routing/review.mjs
for engine in chromium webkit
do
  SHERO_RUNTIME=test SHERO_TEST_SLOT=benchmark pnpm exec playwright test --browser="$engine" tests/browser/{commute-review,transcript-recovery,ask-journeys,ask-outage,ask-clarifications}.spec.ts
done
pnpm test:fold --trips-inner
pnpm test:fold --trips-cover
pnpm test:rotation --trips
python3 -B resources/docs/validation/travel-unchanged/verify.py
```

The Safari command requires the dedicated **Shero UAT** simulator booted. The separate S22 mode is `pnpm test:fold --trips-s22`. The verifier reads saved evidence and checks source hashes at this commit. New application builds have new IDs.

Earlier records include [S04](../s04-review/README.md), [M21](../m21/README.md), [Direct Review](../commute-review/index.html), [Ask Shero](../ask-reliability/README.md) and [CPU reliability](../ask-cpu/README.md). No schema migration, release, real enrollment or training is included.
