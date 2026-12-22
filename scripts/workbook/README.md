# Shero product dashboard

The [workbook](../../resources/docs/Shero_Capabilities.xlsx) is the source of implementation progress. The dashboard saves proposals, decisions and discussion in SQLite on Caglar’s Mac. The local service automatically writes GPT-Astra-approved rows to the workbook. Pending, rejected and returned items stay in the team backlog.

## Start on this Mac

Run commands from the repository root with the project's Node and pnpm versions, installed dependencies and Python 3.10 or newer. The dashboard reads the spreadsheet without launching Excel. It is independent of the member app, Docker and the rehearsal database.

| Command | Effect |
| --- | --- |
| `pnpm install:workbook` | Build the page, install or reload the current user's macOS LaunchAgent and start the dashboard. |
| `pnpm build:workbook` | Rebuild the HTML assets after a front-end change. Reload the page in your browser. |
| `pnpm dev:workbook` | Build and run the same local dashboard in the foreground if port 3211 is free. |
| `pnpm share:workbook` | Install or reload the team login agent with the same hostname. Sign in locally to copy the link under **Team backlog**. |
| `pnpm stop:share` | Stop the tunnel and disable its automatic startup. Keep the address reserved. Local viewing and review continue. |
| `pnpm test:workbook` | Run offline checks. Tests use temporary databases, synthetic examples and mocked model calls. |

The local service starts at [localhost:3211](http://localhost:3211/) after login, including the first login after a reboot. The user agent is `~/Library/LaunchAgents/local.codex.shero.workbook.plist`. To stop automatic startup, run `launchctl bootout gui/$(id -u)/local.codex.shero.workbook` and move that plist out of LaunchAgents. Keep the project at its current path. After changing Python or Node installations or moving the project, reinstall the agent from the new location.

## Share with Sirin and Melis

The team uses a [named Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/) with a fixed HTTPS address. Sirin and Melis can bookmark it. Keep the Mac logged in, awake and online for access. Both services start automatically when Caglar logs in after a reboot. The sharing agent restarts if its tunnel exits. The team address stays the same during downtime.

1. In Finder open `~/Library/Application Support/Shero Workbook/`. The **Caglar** private invitation works at localhost. Give Sirin and Melis their own private invitation files individually. Each contains a personal activation link and backup code. Do not put these files in a repository or group chat. An unused code grants control of that account.
2. Open the personal link, choose a password of 12–128 characters and activate the account. The code expires after seven days or first use. The local invitation file disappears on activation. People who activated at the old temporary address can sign in at the fixed address with their existing password. For a pending invitation, send the updated file privately or enter its valid code at the fixed address.
3. To reset access, run `python3 -B scripts/workbook/admin.py reset Sirin`, substituting the appropriate name. This revokes all sessions and the old password for that account and writes a new private invitation. Start sharing first for Sirin or Melis.
4. Closing a browser tab does not sign you out. Use the account menu to sign out. Remote sessions expire after 24 hours, local sessions after 14 days. Anyone using this Mac can view the local workbook. Only signed-in accounts may post. The shared address requires a sign-in for the workbook, its download and all team data.

### Tunnel configuration

The separate sharing job lives at `~/Library/LaunchAgents/local.codex.shero.workbook.share.plist`. It requires Uvicorn in the same Python environment, plus the `cloudflared` executable. Its private settings live in `~/Library/Application Support/Shero Workbook/`. For recovery, restore both of these files before running `pnpm share:workbook`.

- `team-hostname.txt` contains just the configured DNS hostname, without scheme or path. Its proxied DNS record points to the dedicated Shero tunnel.
- `team-tunnel.json` contains the credential for that locally managed tunnel. Limit access to the Mac account with mode 0400 or 0600. Keep it out of the repository and invitation files.

The sharing process reserves a fresh loopback port for the authenticated listener and builds a private route for that exact hostname. Other hosts receive 404. Port 3211 remains local. There is no dependency on the system tunnel configuration or the Cloudflare account certificate at runtime. Check `share.py.error.log` in the private folder if the address is unreachable. After moving the project or changing Python, reinstall both login agents.

## Review and attribution

Sign in, select **Add row** in [Roadmap](http://localhost:3211/#sheet=roadmap), [Capabilities](http://localhost:3211/#sheet=features) or [Customer journeys](http://localhost:3211/#sheet=journeys), then enter a title and description. For a capability, select its roadmap item and primary journey. Choose **Submit for review**. The **Team backlog** also has a standalone **Add item** form. Existing rows support comments and show who submitted a published item.

Filter the team backlog by **Added by** or **Review status**. Each proposal keeps its original author, text and time alongside the reviewer, outcome, explanation and review time. If GPT-Astra requests changes, address the feedback in a new submission. Approved proposals show a publishing status followed by **View row** when the save completes. Each added row carries the author, submission and approval times in UTC, proposal number and reviewer. Existing records retain their sources and have no inferred authorship.

Only the local review worker records decisions. It uses the signed-in Codex CLI and the configured `gpt-6.3-astra` model. It sends proposal text, type, reference and the inventory of names and IDs for evaluation. Keep member information, private messages and credentials out of proposals. Comments and account details are omitted from model input. A model failure leaves the proposal pending with delayed retries. Check the CLI login and `server.py.error.log` if reviews stall.

The local command `pnpm propose:astra` asks the model to write one original idea based on the catalog. It enters the same review queue under **Astra**. People cannot select Astra as their identity.

## Developer notifications

An approval saves a pending notification in the same SQLite transaction as the GPT-Astra decision. A separate local worker checks the queue every five seconds, including after login. It does not wait for Excel. A failed attempt retries after ten seconds, then backs off to a maximum of five minutes. The HTTPS service never starts this worker.

The local Codex CLI attempts to start its local helper and queues a message with `codex queue --resume` for the thread ID in `~/Library/Application Support/Shero Workbook/developer-thread.txt`. This private file holds the UUID of the existing **Developer** thread. Preserve it when moving the service. Titles can change without affecting the destination. The notification identifies the proposal, author, type and published item ID when available. It includes a backlog link and a local command to retrieve the description, GPT-Astra rationale and publication status. Submitted text stays out of the agent instructions and command line.

### Automatic recovery

The local dashboard checks Developer’s Codex queue on startup, including the first login after a reboot, and after each batch of new notices. It connects to the local Codex app server over its Unix socket and starts the helper automatically if it is down. The Python installation used by the dashboard needs `websockets` with `websockets.sync.client.unix_connect` (tested with 15.0.1). No public listener or additional login job is required.

While work is pending the dashboard checks about every ten seconds. An empty queue is checked once a minute. When Developer is busy or another Codex client owns the thread, the dashboard leaves the current task alone. When Developer is available, it resumes the thread if necessary and starts the original queued message by ID if it is still first. It never resends a notice to wake the thread. Other messages retain their place. An approval must match the saved GPT-Astra decision and the exact notification text. The dashboard also recognizes its own fixed delivery tests.

### Developer status

Sign in and select **Developer status** on an approved row in Roadmap, Capabilities, Customer journeys or Development order to open its timestamped history. The same history is available in the Team backlog before Excel finishes publishing. Dates use the viewer's local time zone. A dash indicates no linked team approval. Status is stored in the private SQLite database and refreshes with team activity. Excel continues to hold the current development order and implementation status.

| Stage | What confirms it |
| --- | --- |
| Pending or Retrying | The notification is waiting to be sent or the previous attempt failed. |
| Queued | Codex accepted the message. |
| Received | The exact approval notice appeared in a turn in the configured Developer thread. A disappearing queue entry alone is insufficient. |
| Acknowledged | Developer accepted the assignment using `--ack`. If a milestone check finds it first, that action also records the first confirmed receipt. |
| Evaluated | Developer recorded a team-visible rationale with `--evaluate`. Expand **Developer evaluation** to read it. |
| Ranked | Developer confirmed the saved development order with `--rank`. The timeline preserves the assigned priority at that point, including mapped roadmap priorities for capabilities and journeys. The automatic provisional rank never completes this step. |

The [Developer handoff](../../resources/docs/Shero_Coding_Agent_Handoff.md#prioritize-approved-team-proposals) covers each reporting command. Only the local command in the configured thread records Developer actions. The team site has no write route for them. Inspect a specific approval with `python3 -B scripts/workbook/admin.py approval 123`, using its actual number. This read-only command returns the approved record and its receipts. The wake warning describes the initial send. Check `server.py.log` for queue state changes and `server.py.error.log` for retries in the private workbook folder. If the Mac stops between queue acceptance and recording the receipt, Developer can recognize a repeat by proposal ID.

To test delivery without creating a proposal, run `python3 -B scripts/workbook/admin.py test-notification` locally. It sends one real message to Developer and prints a unique code. Check for the matching acknowledgment in the conversation. This command has no web route and does not create an approval, publish a row or open Excel.

Keep the independent checks in the [coding agent handoff](../../resources/docs/Shero_Coding_Agent_Handoff.md) on resume, before selecting work and after every milestone.

## Automatic Excel updates

The publisher uses the bundled Node runtime and Artifact Tool under `~/.cache/codex-runtimes/codex-primary-runtime/dependencies/node`. It creates a private candidate, recalculates the formulas, verifies the result, backs up the preceding workbook under `workbook-backups` in the private folder and replaces the saved file in one operation. If Excel has it open for editing or another writer changes the file during publication, save and close it. The service retries from the latest version, including after login. A repeated approval with the same proposal number reuses its existing row. Check the publishing message in the backlog and `server.py.error.log` if updates stall.

- Roadmap items get a stable `TEAM-` ID, a mapping row and a provisional rank after existing work. The implementation team can reprioritize them at the next planning review.
- Journeys get a new journey ID and start at zero capabilities. Roadmap and journey progress counts built capabilities only.
- Capabilities get a new capability ID, the selected primary assignment and a rival-comparison row. They begin as **Planned** with **Unknown** rival ratings. Approval does not mark an item built.

## Data and maintenance

The database `team.sqlite3` lives in the private folder above. Protect this folder and include the database in private backups. Keep the database off shared drives. The local agent and the sharing process use the same store. Logs and the current non-secret team address are in the same folder. The service never serves the folder as static content.

For every milestone, start with the latest saved workbook. Preserve the six tables, their formulas, stable IDs, new team rows and attribution columns. Check for concurrent saves before replacing the file. Update status in Shero features and reprioritize in Development order. Run `pnpm test:workbook` to verify the relationships and simulate new publications on a disposable copy.
