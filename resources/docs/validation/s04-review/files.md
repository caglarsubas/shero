# S04 file inventory

These 32 source and test files accompany the [build status](../../BUILD_STATUS.md), [capability workbook](../../Shero_Capabilities.xlsx) and [verification evidence](README.md). Paths are relative to the repository root. Each file matches the [isolated test copy](sources.sha256).

## Review and integration

- [apps/web/app/artwork.tsx](../../../../apps/web/app/artwork.tsx)
- [apps/web/app/exact-wording.tsx](../../../../apps/web/app/exact-wording.tsx)
- [apps/web/app/matching-choices.tsx](../../../../apps/web/app/matching-choices.tsx)
- [apps/web/app/memory.tsx](../../../../apps/web/app/memory.tsx)
- [apps/web/app/private-review.css](../../../../apps/web/app/private-review.css)
- [apps/web/app/reason-review.tsx](../../../../apps/web/app/reason-review.tsx)
- [apps/web/app/review-summary.css](../../../../apps/web/app/review-summary.css)
- [apps/web/app/review-summary.tsx](../../../../apps/web/app/review-summary.tsx)
- [apps/web/app/review.tsx](../../../../apps/web/app/review.tsx)
- [apps/web/app/shero.css](../../../../apps/web/app/shero.css)
- [apps/web/app/shero.tsx](../../../../apps/web/app/shero.tsx)

## Permission contracts and persistence

- [packages/contracts/interview.ts](../../../../packages/contracts/interview.ts)
- [packages/db/interview.ts](../../../../packages/db/interview.ts)
- [packages/domain/interview.ts](../../../../packages/domain/interview.ts)

## Automation

- [tests/browser/account-access.spec.ts](../../../../tests/browser/account-access.spec.ts)
- [tests/browser/exact-wording.spec.ts](../../../../tests/browser/exact-wording.spec.ts)
- [tests/browser/journey.spec.ts](../../../../tests/browser/journey.spec.ts)
- [tests/browser/memory.spec.ts](../../../../tests/browser/memory.spec.ts)
- [tests/browser/next-step.spec.ts](../../../../tests/browser/next-step.spec.ts)
- [tests/browser/private-recipient.spec.ts](../../../../tests/browser/private-recipient.spec.ts)
- [tests/browser/proposals.spec.ts](../../../../tests/browser/proposals.spec.ts)
- [tests/browser/review-drafts.spec.ts](../../../../tests/browser/review-drafts.spec.ts)
- [tests/browser/review-result.spec.ts](../../../../tests/browser/review-result.spec.ts)
- [tests/exact-review-journey.ts](../../../../tests/exact-review-journey.ts)
- [tests/exact-sharing.test.ts](../../../../tests/exact-sharing.test.ts)
- [tests/fold/exact-review.ts](../../../../tests/fold/exact-review.ts)
- [tests/fold/memory.ts](../../../../tests/fold/memory.ts)
- [tests/fold/usb.ts](../../../../tests/fold/usb.ts)
- [tests/ios.ts](../../../../tests/ios.ts)
- [tests/mobile.ts](../../../../tests/mobile.ts)
- [tests/rotation/Rotation.swift](../../../../tests/rotation/Rotation.swift)
- [tests/rotation/safari.ts](../../../../tests/rotation/safari.ts)

## Scope

The build includes the existing lowercase wordmark and the wording helper’s narrower field and value types from the shared checkout. The printed “o” is clipped beneath the orbital SVG for contrast and forced colors. The account access regression checks restored focus before the next keyboard action. The account implementation is unchanged.

The isolated checkout used M24 plus these files with its frozen dependencies. Concurrent design studies, workbook dashboard code and matching research remain separate. No migration, dependency or runtime setting changed.

[Gallery](index.html) · [Evidence checksums](evidence.sha256)
