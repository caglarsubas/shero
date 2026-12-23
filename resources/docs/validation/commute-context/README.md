# Ask Shero · Keeping a commute separate from date travel

23 December 2026 UTC · G1 / J04 · Browser build `5E9RxNGvObrk7oA_kjGx4` · Fictional accounts

A member described a 45-minute commute and approved a separate 30-minute travel limit for matching. Before the fix, “Who can see my commute?” returned the date limit’s matching deadline. “Make that 20 minutes” then opened a date edit. A second failing test reproduced the same misclassification with a simulated `travel_visibility` result. Neither failure wrote a change.

The local parser now recognizes a commute and travel to work separately. Such requests bypass classification. The answer explains the private use policy and links to the member’s own memory review. It carries no date fact, permission fields, amount, refresh text or continuation. Even a valid prior date selection cannot bind a commute to that limit.

| Member action | Verified result | Chromium | WebKit |
| --- | --- | --- | --- |
| Ask who can see a commute after a date lookup | No matching deadline, date draft or save control | [Private answer](chromium/commute.png) | [Private answer](webkit/commute.png) |
| Give a duration without naming the trip | One question. Choosing the commute leaves the date limit alone. | [Trip choices](chromium/trip.png) | [Trip choices](webkit/trip.png) |
| Select the date limit and give the same duration | A private 30 → 20 draft explains that saving withdraws matching. Cancel restores focus and preserves 30. | [Date draft](chromium/date-lookup.png) | [Date draft](webkit/date-lookup.png) |

The trip-choice frames show the same clarification reached from a fresh request. The browser tests also exercised that question after the commute lookup. The direct date request still works after choosing the commute. Both paths retained an unchanged owner profile. The service tests checked commands, consents, disclosures, messages and queued work.

[Commands and results](checks.txt) · [Changed source hashes](sources.sha256) · [Original 41 cases](../../ai-intelligence/suite/README.md)

The additional routing checks use local rules and simulated classifier responses. The 390 × 844 browser checks used keyboard events. They do not establish native-device behavior or model latency. The [physical S22 evidence](../ask-reliability/README.md) covers the preceding build.
