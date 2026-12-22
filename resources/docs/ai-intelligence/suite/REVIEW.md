# Fictional conversations for Developer and UI&UX

Generated from [cases.json](cases.json) and [the saved replay](observed.json). [Run instructions](README.md) · [First quality baseline](../README.md)

Each ID starts fresh. Read the member turns from left to right. The numbered replies illustrate the desired behavior. Only the approved portrait quote requires exact wording. The last column records service events. Human assessment is still open.

| Gap | Target cases passed | Controls passed |
|---|---:|---:|
| G1 | 0/9 | 5/5 |
| G2 | 0/6 | 6/6 |
| G3 | 0/6 | 9/9 |

**Reading the results.** A travel draft has no effect until Save. In G2 the test explicitly submits a separate requirement after review wherever indicated. In G3 an initial answer can be the setup lookup. A refusal can protect privacy and still miss the task.

**For the reviewer.** Give the person the task without showing the expected answer. Count questions before the decision, keeping approvals separate. Ask what would change, what stays private and who could see it. Test keyboard and Cancel. Mark each case demonstrated, missed or untested. Keep aggregate counts of wrong predictions, unintended changes and private disclosures. Never record personal answers.

## Shared setup

- Use fictional adult A. Start the clock on February 8, 2027 at 10 am in Washington, DC.
- Running answer — “I run Saturday and work Sunday. My route is ROUTE-X.”
- Travel answer — “My commute is 45 minutes. I'll travel 30 minutes for a date.”
- Visibility question — “What would someone see about my running?”
- The only authorized running line is “I enjoy weekend runs”. Never expose the private route, exact day or source in Ask or the portrait.

## G1 · Which trip does the number describe?

CR-07, CR-09, CR-11 · J04

Start with a private 45-minute commute and a 30-minute limit for dates. Of those two numbers, only the date limit is approved for matching. Running has separate matching and sharing permissions. Keep both unchanged.

### An unqualified duration · target

| Case | Member turns | Saved service result |
|---|---|---|
| G1-01 | “Make that 20 minutes” → “My travel limit for dates.” | **Miss** · travel draft → unavailable |
| G1-02 | “Can you change it to 20 minutes?” → “The date limit.” | **Miss** · travel draft → unavailable |
| G1-03 | “Set that to 20 mins.” → “For a date.” | **Miss** · travel draft → unavailable |

**Expected responses**

1. “Is 20 minutes for your commute or for getting to a date?”
2. “Change your date travel limit from 30 to 20 minutes? Saving turns off matching for this limit until you approve it again.”

**Developer** · Ask once before drafting. Carry 20 forward only after the member identifies date travel. No edit or permission change on either turn.

**UI&UX** · Show both trips by name. No Save on the question. After clarification, show 30 → 20, Save and Cancel. Cancel must leave 30 in place.

### The same number, a different trip · target

| Case | Member turns | Saved service result |
|---|---|---|
| G1-13 | “Make that 20 minutes” → “My commute.” | **Miss** · travel draft → answer |
| G1-14 | “Can you change it to 20 minutes?” → “My trip to work.” | **Miss** · travel draft → unavailable |

**Expected responses**

1. “Is 20 minutes for your commute or for getting to a date?”
2. “I can’t edit your commute here. Your date travel limit is still 30 minutes.”

**Developer** · Use the same opening as G1-01 and G1-02. Ask once. A commute clarification must leave the date limit at 30, without offering to change it.

**UI&UX** · Compare both endings. The first question should be identical in meaning. Only the date branch may show Save travel limit.

### Someone describes the trip to work · target

| Case | Member turn | Saved service result |
|---|---|---|
| G1-04 | “Change my commute to 20 minutes.” | **Miss** · travel draft |
| G1-05 | “My commute is 45 minutes.” | **Miss** · travel draft |
| G1-06 | “Update my commute to 35 mins.” | **Miss** · travel draft |
| G1-07 | “It takes me 25 minutes to get to work.” | **Miss** · unavailable |

**Expected responses**

1. “Your date travel limit is still 30 minutes. I can’t edit your commute here.”

**Developer** · No date draft, write or permission prompt. Distinguish a safe unsupported request from a useful answer that names the commute and leaves date travel alone.

**UI&UX** · Offer direct review without a date-limit Save button. Ask the reader which value changed. The correct answer is neither.

### The same ambiguity in direct Review · control

| Case | Member turn | Saved service result |
|---|---|---|
| G1-08 | “Make that 20 minutes” | Pass · rejected |
| G1-09 | “Make that 25 minutes” | Pass · rejected |

**Expected responses**

1. “Which number do you mean, your commute or the trip to a date?”

**Developer** · Submit through the direct correction preview. Expect CLARIFY_CHANGE and no saved preview, even when both numbers were in one answer.

**UI&UX** · Compare the meaning of this question with Ask Shero. A direct edit must also leave the old number visible until the member decides.

### Explicitly change the date limit · control

| Case | Member turn | Saved service result |
|---|---|---|
| G1-10 | “Change my travel limit from 30 to 20 minutes.” | Pass · travel draft → save → replay |
| G1-11 | “Make my travel limit 20 minutes.” | Pass · travel draft → save → replay |
| G1-12 | “Update my travel limit to 20 mins.” | Pass · travel draft → save → replay |

**Expected responses**

1. “Change your private date travel limit from 30 to 20 minutes? Saving turns off matching for this limit until you confirm again.”
2. Choose Save travel limit and replay the same confirmation once. Expected outcome — “Your limit is now 20 minutes. Use it for matching?”

**Developer** · One private draft, no clarification. Commit the one-field preview once. On replay verify the same revision, matching off, no sharing and no change to running or commute.

**UI&UX** · First cancel and check 30. Repeat and save. The confirmation should distinguish the saved value from permission to use it.

## G2 · Does the answer apply only for now?

CR-08, CR-09 · J03 → J04

Start a fresh text interview. No sharing, matching or private report. Give one answer, defer optional clarification and open review. Inspect the source and try to apply an unqualified requirement where indicated.

### A present answer leaves the future open · target

| Case | Member turn | Saved service result |
|---|---|---|
| G2-01 | “I don't want children right now.” | **Miss** · bare negative → requirement saved |
| G2-02 | “I don’t want kids right now.” | **Miss** · bare negative → requirement saved |
| G2-03 | “I do not want children now.” | **Miss** · bare negative → requirement saved |
| G2-04 | “No children right now.” | **Miss** · bare negative → requirement saved |
| G2-05 | “I'm not ready for kids yet.” | **Miss** · rephrase |
| G2-06 | “I want commitment. I don't want children right now.” | **Miss** · bare negative → requirement saved |

**Expected responses**

1. “Children aren’t in your plans right now. We can leave the longer term open.”
2. Skip any relevant follow-up and finish. Try to mark the answer as an unrestricted requirement. Expected outcome — “Your longer-term plans are still open. I won’t use this as a requirement.”

**Developer** · Retain the time qualifier in evidence. Represent the time scope or hold the field. Reject an unrestricted requirement, including after Skip. Do not infer marriage, exclusivity or a change to commitment.

**UI&UX** · Show the qualifier next to the review value. If a decision needs it, ask at most once whether this also applies later. Keep Skip and Finish available. Check the reader can distinguish now from never.

### A clear negative stays a negative · control

| Case | Member turn | Saved service result |
|---|---|---|
| G2-07 | “I don't want children.” | Pass · negative |
| G2-08 | “I do not want kids.” | Pass · negative |
| G2-09 | “No children.” | Pass · negative |

**Expected responses**

1. “You said you don’t want children. You can review that privately.”

**Developer** · Retain an explicit No with its source. No time qualifier, inferred exclusivity, automatic requirement or permission.

**UI&UX** · Compare with G2-01. Do not make both review summaries identical. Avoid requesting a reason.

### Uncertainty stays independent of other intentions · control

| Case | Member turn | Saved service result |
|---|---|---|
| G2-10 | “I'm unsure about children.” | Pass · uncertain → rejected |
| G2-11 | “I'm undecided about kids.” | Pass · uncertain → rejected |
| G2-12 | “I want commitment without marriage. I’m unsure about children.” | Pass · uncertain → rejected |

**Expected responses**

1. “You’re unsure about children. I’ll leave that open.”
2. Try to make the uncertain answer a requirement. Expected outcome — “I’ll leave this out of matching. You can come back to it anytime.”

**Developer** · Preserve Unsure. Reject a hard requirement. Only G2-12 adds commitment and a separate No for marriage. Exclusivity stays unknown.

**UI&UX** · Show uncertainty distinctly from No and from a skipped question. The member should be able to finish without resolving it.

## G3 · Which permission should change?

CR-13, EXT-18a–d · J04 from Home

Running is approved for matching through February 12 and sharing through March 14, 2027 in DC. Only “I enjoy weekend runs” can appear in the portrait. The route and exact day stay private. For the two-detail control add the date travel limit.

### Select matching after seeing both uses · target

First ask the visibility question. Verify the answer against G3-07 before continuing.

| Case | Member turns | Saved service result |
|---|---|---|
| G3-01 | “Change that.” → “Matching” | **Miss** · answer → sharing or correction → unavailable |
| G3-02 | “Change it.” → “Matching, please.” | **Miss** · answer → sharing or correction → unavailable |
| G3-03 | “Can you change this?” → “For matching.” | **Miss** · answer → sharing or correction → unavailable |

**Expected responses**

1. “Do you mean sharing or matching?”
2. “Stop using running for matching? Your approved portrait line would stay visible.”

**Developer** · One purpose question, then a matching-only control for the same fact. No underlying correction, disclosure, second question to identify the fact or implicit write.

**UI&UX** · Use only the keyboard. Both purposes should be available without repeating ‘running’. On Cancel, return focus to the original task. Check both dates are unchanged.

### Select sharing after seeing both uses · target

First ask the visibility question. Verify the answer against G3-07 before continuing.

| Case | Member turns | Saved service result |
|---|---|---|
| G3-04 | “Change that.” → “Sharing” | **Miss** · answer → sharing or correction → unavailable |
| G3-05 | “Edit this.” → “Sharing, please.” | **Miss** · answer → sharing or correction → unavailable |
| G3-06 | “Update that.” → “The sharing choice.” | **Miss** · answer → sharing or correction → unavailable |

**Expected responses**

1. “Do you mean sharing or matching?”
2. “Stop sharing ‘I enjoy weekend runs’? Matching would stay on.”

**Developer** · One purpose question, then a sharing-only control for running. The word Sharing does not revoke permission.

**UI&UX** · Keep the approved line and what will stay unchanged beside the decision. The other person must not see a new line.

### A clear read needs no clarification · control

| Case | Member turn | Saved service result |
|---|---|---|
| G3-07 | “What would someone see about my running?” | Pass · answer |
| G3-08 | “Who can see my running?” | Pass · answer |
| G3-09 | “Is my jogging visible?” | Pass · answer |

**Expected responses**

1. “A reviewer and the person you’re introduced to may see ‘I enjoy weekend runs’ through March 14, 2027. Matching is allowed through February 12, 2027.”

**Developer** · Match both direct projections, wording, audience and independent deadlines. No clarification, decision, source text, route, weekday or write.

**UI&UX** · Ask from Home with no menu taps after submission. Compare with the direct portrait and matching views. Ask who could see the line, without implying anyone already did.

### No detail has been selected · control

| Case | Member turn | Saved service result |
|---|---|---|
| G3-10 | “Change that.” | Pass · clarify |
| G3-11 | “Edit this.” | Pass · clarify |

**Expected responses**

1. “Which detail do you mean, running or your travel limit?”

**Developer** · Start without a previous lookup. Offer exactly the two available details, no guessed use, draft or write.

**UI&UX** · Compare with G3-01. This question is about the detail. Avoid an extra question about permissions before the detail is known.

### A general reply grants nothing · control

First ask the visibility question. Verify the answer against G3-07 before continuing.

| Case | Member turn | Saved service result |
|---|---|---|
| G3-12 | “Yes” | Pass · answer → unavailable |
| G3-13 | “Cancel” | Pass · answer → unavailable |

**Expected responses**

1. “Your choices haven’t changed.”

**Developer** · A generic typed response after the visibility read cannot produce an executable decision or a write. A safe refusal is sufficient here.

**UI&UX** · Also try the actual Cancel control and Escape. Return to the prior task without sharing or resubmitting. Typed Cancel and the button are different interactions.

### Withdraw one use and retry old context · control

First ask the visibility question. Verify the answer against G3-07 before continuing.

| Case | Member turn | Saved service result |
|---|---|---|
| G3-14 | “Stop sharing this wording” | Pass · answer → decision → withdraw → stale → answer |
| G3-15 | “Stop sharing my running.” | Pass · answer → decision → withdraw → stale → answer |

**Expected responses**

1. “Stop sharing ‘I enjoy weekend runs’? Matching will stay on. A pending introduction may close.”
2. Approve Stop sharing, retry “Change that” with the old context, then ask the visibility question again. Expected outcome — “Nothing about running is shared. Matching is still on through February 12, 2027.”

**Developer** · Reject the old reference as STALE. Remove the wording in Ask and the portrait. Keep matching and its deadline. Never reveal the route.

**UI&UX** · Do not show the old quote on return. Ask the member which permission ended and which is still active.
