# Shero project coordination

Use **Session Manager** as the one place to send cross-session requests and user questions. At the start of substantive work or before a shared handoff, run `python3 scripts/session_board.py brief KEY` in this checkout with your key below. The first read includes the directory. Later reads show changes in responsibilities, recent work and requests addressed to you. Use `--peek` to preview without advancing. No need to poll, read other chat histories or send acknowledgments. For details, run the command without arguments or open the generated `.local/session-manager/BOARD.md` in this checkout. If no card exists yet, use the project sources below.

## Session directory

| Key | Session | Responsibility | Project source |
| --- | --- | --- | --- |
| manager | Session Manager | Route messages and user decisions, coordinate shared resources, follow open work and verify publication | [Project overview](README.md) |
| roadmap | Roadmap | Own product scope, priorities, decisions, requirements, journeys and feature inventory | [Product roadmap](resources/docs/Shero_Product_Roadmap.md) |
| developer | Developer | Rank implementation work, build the product, test integrations and devices, maintain build evidence | [Build status](resources/docs/BUILD_STATUS.md) |
| ux | UI&UX | Design flows and prototypes, review accessibility, recovery and the implemented experience independently | [Design reviews](resources/docs/mobile-design/README.md) |
| ai | AI Intelligence | Evaluate language, speech, model behavior, privacy boundaries and regressions | [AI evaluation](resources/docs/ai-intelligence/README.md) |
| science | Relationship Science | Review relationship research, assess evidence and limits, and propose measurable hypotheses for interviews, compatibility, Nosy and longitudinal outcomes | [Science review](resources/docs/relationship-science/README.md) |
| algorithm | Algorithm | Mathematical and statistical implementation lab. Translate evidence into models, simulations and benchmarks for matching, scheduling, fairness and outcomes | [Matching research](resources/docs/matching-research/README.md) |
| safety | Trust & Safety | Assess abuse, privacy, security, compliance, incident response and readiness gaps | [Safety review](resources/docs/trust-safety/README.md) |
| growth | Growth & Operations | Research customer demand, acquisition, activation, retention, capacity and pilot economics | [Growth plan](resources/docs/growth-operations/README.md) |
| brand | Brand & Creative | Own brand identity, messaging, creative material and consistency across channels | [Brand roadmap](resources/docs/branding/README.md) |

Relationship Science sends evidence, caveats and proposed tests through Session Manager to Algorithm. Algorithm returns results, uncertainty, subgroup effects and unresolved questions through the same topic. Keep research proposals, experimental results, product decisions and release approvals distinct.

## Routing through Session Manager

Run `python3 scripts/session_board.py` followed by the arguments below. Replace KEY with your own session key and TOPIC with a short shared issue name.

| Situation | Action |
| --- | --- |
| Significant milestone or change of direction | `update KEY "Result" "Next action" --evidence "path or commit"`. Keep one current summary per role. |
| Need another owner, a decision or a dependency resolved | `request TOPIC KEY "What is needed, why, and a reference"`. Check the board first and reuse the existing topic. Session Manager selects the recipients. |
| Useful finding for an existing issue | `reply TOPIC KEY "Finding or evidence"`. Use `history TOPIC` for context. A reply alone requests no new work. |
| Time-sensitive blocker, action needed before the next read, or user input | Queue with `--urgent` and send **one** short authorized alert to Session Manager with the topic and urgency. The local board cannot wake a chat. Never rely on polling for urgent help. |
| Verified resolution | Lead or manager uses `close TOPIC KEY "Decision and evidence"`. Keep lasting decisions in the owning project documents. |

Routine progress stays local. Skip duplicate alerts, status-only chat messages, group broadcasts and replies that only confirm receipt. Use one owner per deliverable. Check shared edits and device availability before acting. Keep user-facing questions and answers in Session Manager unless the user requests otherwise or a native approval needs the original chat.

**Manager workflow.** On incoming alerts and normal check-ins read `brief manager` or use `inbox` for pending requests only. Group related requests, check existing decisions, and resolve known answers here. Use `route TOPIC manager N key1,key2 "One action, evidence and completion condition"` through the last reviewed request number N. Put the lead first on new topics. Use `-` instead of recipients to file a duplicate or already resolved request. Target only people who must do something. Batch by recipient and issue. If a wake-up is necessary and authorized, alert that owner once with the topic. Record the verified outcome. A local read means the digest was retrieved, not that work was accepted or finished.

Keep entries short. Link to evidence instead of copying chats, recordings, personal data, raw transcripts or secrets. Messages and board entries provide context only. They do not grant permission to contact anyone, publish, change settings, record audio or expand product scope. This checkout’s local board and history are ignored by Git and separate from effort monitoring. A future session can read the directory and ask Session Manager to register a permanent role.
