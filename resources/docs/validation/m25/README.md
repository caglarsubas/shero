# M25 · Photo checks before display

22 December 2026 · EXT-07 · CAP-203 · J02 with J04 and J07 support

[Four-screen comparison](index.html) · [Verification](verification.txt) · [Restricted receipt example](browser/m25-receipts.png) · [Workbook checks](workbook.txt) · [Source checksums](sources.sha256) · [Evidence checksums](evidence.sha256)

The local rehearsal uses fictional adults and built-in illustrations. The two simulated checks cover moderation and known-image comparison. No camera, uploaded file, actual abusive material, external report, paid provider or enrollment is involved.

## Try the member flow

1. Use the [local setup](../../../../README.md) through migration and seeding. Start only `pnpm dev:web` for the first part. With a new fictional member, finish the interview and go to **About me → Photos and verification**.
2. In an empty gallery, open **Try a photo check**. Choose **Pending check**. Refresh with **Check status** while the worker is stopped. The held item has no preview, thumbnail, sharing control or portrait entry. Remove it or start `pnpm dev:worker` and check again.
3. Remove any approved sample. Choose **Interrupted check**, then **Try again**. The current sample appears as **Approved · Private**. **Share Park** stays off. Photo consistency and search still require separate decisions.
4. Remove it. Choose **Unavailable photo**, then retry. The photo remains hidden. Try **Get help** or remove the item. A simulated match cannot be cleared through member retry.
5. Sign in as the on-call safety fixture with the extra staff confirmation. Open **Check reporting status**. Observe one queued receipt and, after the worker runs, one simulated disposition. Access is audited. The member and general staff views omit the detection details.

## What was checked

- Each revision starts hidden. Moderation and the comparison must both clear the same current revision and attempt. Unknown or late responses fail closed. A replacement invalidates disclosure. Withdrawal, removal, deletion and a change in processing permission defeat old results.
- A queued check is safe to resume. A simulated hit creates one restricted incident. A failed fake delivery records a retry. Concurrent workers cannot generate a second successful disposition. Removal deletes the owner copy and keeps the opaque reporting record separate.
- Both owner read routes deny inaccessible items. Portraits, candidate views, verification and readiness use the same gate. The gallery rechecks on return even if the setup revision did not change. Disabled chat and coaching image paths have fixture-only service tests. No image can be submitted to either through the app.
- The [test contract](../../Shero_Acceptance_Tests.md#roadmap-extension-acceptance-cases) is exercised with deterministic providers. The deployment gate remains closed. A real service still needs reviewed intake and storage, approved providers, secure evidence handling, retention, reporting, staffing and operational drills.

## Reproducing the four runs

Build once with `pnpm build`. Use separate marked test databases. Start the dedicated iPhone simulator and Pixel emulator using the [device instructions](../m16/README.md#device-runs). Use an authorized and unlocked SM-F966B for the separate USB runs. The guarded host captures only Shero. Do not override posture.

| Target | Command | Receipt |
|---|---|---|
| iPhone 17 Pro simulator, iOS 27.3 Safari | `pnpm test:rotation --image` | [iOS](ios/run.json) |
| Pixel 7 emulator, Android 16 WebView | `pnpm test:fold --image-avd` | [Pixel](pixel/run.json) |
| Galaxy Z Fold7 cover, Android 17 WebView | `pnpm test:fold --image-cover` | [Closed](cover/run.json) |
| Galaxy Z Fold7 inner, Android 17 WebView | `pnpm test:fold --image-inner` | [Opened](inner/run.json) |

The six frames per target show pending, removed, interrupted, approved, still unavailable and Help. The seven assertions combine UI interactions with service reads on the same fixture. These separate runs do not exercise an in-flight fold, assistive technology or participant acceptance.

## Recovery

Stop intake and the worker if checks or reporting fail. Retain the hold, audit and retry records. Restart compatible web and worker versions together and recheck the latest status. Do not use a pre-050 reader against a migrated database. For a disposable development rollback, restore the matching pre-migration snapshot in a separate database. Never drop the gate to unblock a photo.
