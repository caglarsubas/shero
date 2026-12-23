"""Shared Shero status and cross-session handoffs, using the project directory in AGENTS.md."""

import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local" / "session-manager"
STATE = LOCAL / "board.json"
BOARD = LOCAL / "BOARD.md"


def directory():
    roles = {}
    for line in (ROOT / "AGENTS.md").read_text(encoding="utf-8").splitlines():
        if not re.match(r"^\| [a-z][a-z0-9_-]* \|", line):
            continue
        key, name, job, source = (v.strip() for v in line.strip("|").split("|"))
        path = re.fullmatch(r"\[[^\]]+\]\(([^)]+)\)", source)[1]
        if key in roles or ".." in Path(path).parts or Path(path).is_absolute():
            raise ValueError(f"Check session directory for {key}")
        roles[key] = (name, job, path)
    if "manager" not in roles:
        raise ValueError("Missing session directory")
    return roles


def brief(value):
    value = " ".join(value.split())
    if not value or len(value) > 360:
        raise argparse.ArgumentTypeError("Use 1 to 360 characters per field")
    return value


def write(path, content):
    with tempfile.NamedTemporaryFile(
        "w", dir=LOCAL, encoding="utf-8", delete=False
    ) as f:
        f.write(content)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def safe(text):
    return re.sub(r"([\\<>\[\]|`*_])", r"\\\1", text)


def normalized(text):
    return " ".join(text.casefold().split()).rstrip(".!?")


def token_key(topic):
    return sorted(topic.upper().split("-"))


def pending(item):
    return [r for r in item.get("requests", []) if "handled" not in r]


def digest(state, role, now, roles):
    """Return only changes plus outstanding requests. Receipt means read, not accepted."""
    seen = state.setdefault("views", {}).setdefault(role, {})
    out = []

    def changed(key, value):
        h = hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()
        old = seen.get(key)
        seen[key] = h
        return old != h

    # A new role or a change in remit matters even without a status update.
    # Store the digest per reader so a shared directory edit needs no fan-out.
    role_updates = []
    for key, (name, job, _) in roles.items():
        if changed("role:" + key, [name, job]):
            role_updates.append(f"{key} · {name} · {job}")
    for previous in list(seen):
        if previous.startswith("role:") and previous[5:] not in roles:
            role_updates.append(f"{previous[5:]} · removed from the directory")
            del seen[previous]
    partners = set()
    for key, item in state["issues"].items():
        if item.get("closed"):
            if role in item["owners"] and changed("closed:" + key, item["closed"]):
                out.append(f"{key} resolved · {item['closed']['note']}")
            continue
        if role == "manager":
            for req in pending(item):
                flag = "URGENT" if req.get("urgent") else "INBOX"
                out.append(
                    f"{flag} {key} #{req['id']} from {req['by']} · {req['note']}"
                )
        for msg in item.get("routes", []):
            if role in msg["to"] and role not in msg["read"]:
                out.append(f"TO YOU {key} · {msg['note']}")
                msg["read"][role] = now
        if role == "manager" or role in item["owners"]:
            partners.update(item["owners"])
            if changed("issue:" + key, [item["ask"], item["goal"], item["owners"]]):
                if not any(
                    m["note"] == item["ask"] and role in m["to"]
                    for m in item.get("routes", [])
                ):
                    out.append(f"{key} · {item['owners'][0]} leads · {item['ask']}")
            latest = {r["by"]: r for r in item["events"] if r["by"] != role}
            for sender, event in latest.items():
                if changed("note:" + key + ":" + sender, event["note"]):
                    out.append(f"{key} · {sender} · {event['note']}")
    for key, card in state["cards"].items():
        if key != role and changed(
            "card:" + key, [card["done"], card["next"], card.get("evidence")]
        ):
            if key in partners:
                out.append(f"{key} · {card['done']} → {card['next']}")
            else:
                summary = card["done"]
                if len(summary) > 112:
                    summary = summary[:111].rsplit(" ", 1)[0] + "…"
                out.append(f"{key} · {summary}")
    if role_updates:
        out.append("Session directory")
        out.extend(role_updates)
    state.setdefault("last_read", {})[role] = now
    return "\n".join(out) or "No changes."


def render(roles, state):
    lines = [
        "# Shero session board",
        "",
        "Local to this checkout · times in UTC · last reported status, not live presence.",
        "Use [project instructions](../../AGENTS.md) to update. Questions for the user go through Session Manager.",
        "",
        "## Open issues",
        "",
    ]
    issues = state["issues"]
    opened = [k for k, v in issues.items() if not v.get("closed")]
    if not opened:
        lines.extend(["No open handoffs recorded.", ""])
    for key in opened:
        item = issues[key]
        labels = [roles.get(k, (k,))[0] for k in item["owners"]]
        lines += [
            f"### {key} · {labels[0]} leads · {', '.join(labels[1:])}",
            "",
            safe(item["ask"]),
            "",
            "**Done when** " + safe(item["goal"]),
            "",
        ]
        if pending(item):
            lines.append(f"- **Manager inbox** · {len(pending(item))} outstanding")
        if item.get("routes"):
            r = item["routes"][-1]
            lines.append(
                f"- **Latest routing** · {', '.join(r['to']) or 'filed here'} · {safe(r['note'])}"
            )
        replies = {r["by"]: r for r in item["events"]}
        for role in item["owners"]:
            if role in replies:
                note = replies[role]
                lines.append(f"- **{role}** · {note['at']} · {safe(note['note'])}")
            else:
                lines.append(f"- **{role}** · awaiting update since {item['at']}")
        lines.append("")
    lines += ["## Responsibilities and recent work", ""]
    for key, (name, job, path) in roles.items():
        entry = state["cards"].get(key)
        lines += [f"### [{name}](../../{path}) · `{key}`", job + ".", ""]
        if entry:
            lines += [
                f"- {entry['at']} · {safe(entry['done'])}",
                f"- **Next** {safe(entry['next'])}",
            ]
            if entry.get("evidence"):
                lines.append("- **Reference** " + safe(entry["evidence"]))
        else:
            lines.append("No recent report in this checkout.")
        lines.append("")
    lines += ["## Recently resolved", ""]
    closed = sorted(
        (i["closed"]["at"], k, i["closed"])
        for k, i in issues.items()
        if i.get("closed")
    )
    for at, key, result in closed[-5:][::-1]:
        lines.append(f"- **{key}** · {at} · {result['by']} · {safe(result['note'])}")
    if not closed:
        lines.append("No recorded decisions yet.")
    return "\n".join(lines) + "\n"


def main():
    roles = directory()
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action")
    actions.add_parser("inbox", help="Show unresolved requests grouped by topic")
    for op in (
        "brief",
        "update",
        "open",
        "reply",
        "close",
        "history",
        "request",
        "route",
    ):
        cmd = actions.add_parser(op)
        if op not in ("update", "brief"):
            cmd.add_argument("topic")
        if op != "history":
            cmd.add_argument("role", choices=roles)
        if op == "brief":
            cmd.add_argument(
                "--peek", action="store_true", help="Do not advance the read position"
            )
        elif op == "update":
            cmd.add_argument("done", type=brief)
            cmd.add_argument("next", type=brief)
            cmd.add_argument("--evidence", type=brief)
        elif op == "open":
            cmd.add_argument("peers", help="comma-separated role keys")
            cmd.add_argument("ask", type=brief)
            cmd.add_argument("goal", type=brief)
        elif op == "route":
            cmd.add_argument(
                "through", type=int, help="Last reviewed request number in this topic"
            )
            cmd.add_argument(
                "to", help="Comma-separated keys or - to file without a reminder"
            )
            cmd.add_argument("note", type=brief)
        elif op in ("reply", "close", "request"):
            cmd.add_argument("note", type=brief)
            if op == "request":
                cmd.add_argument(
                    "--urgent",
                    action="store_true",
                    help="Prioritize a real blocker. Does not send a chat.",
                )
    args = parser.parse_args()
    os.umask(0o077)
    LOCAL.mkdir(parents=True, exist_ok=True)
    with (LOCAL / "board.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        state = (
            json.loads(STATE.read_text())
            if STATE.exists()
            else {"cards": {}, "issues": {}}
        )
        now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M")
        items = state["issues"]
        op = args.action
        result = None
        if op == "inbox":
            groups = [
                (key, pending(item)) for key, item in items.items() if pending(item)
            ]
            for key, requests in sorted(
                groups,
                key=lambda g: (not any(r.get("urgent") for r in g[1]), g[1][0]["at"]),
            ):
                print(key, "·", len(requests), "pending")
                for r in requests:
                    print("!" if r.get("urgent") else "-", r["id"], r["by"], r["note"])
            if not groups:
                print("No pending requests.")
            return
        if op == "brief":
            result = digest(state, args.role, now, roles)
            if args.peek:
                print(result)
                return
        elif op == "update":
            state["cards"][args.role] = dict(
                at=now, done=args.done, next=args.next, evidence=args.evidence
            )
        elif op:
            key = args.topic.upper()
            if not re.fullmatch("[A-Z0-9][A-Z0-9-]{0,47}", key):
                parser.error("Use a short issue name with letters, digits and hyphens")
            active = next(
                (
                    k
                    for k, i in items.items()
                    if not i.get("closed") and token_key(k) == token_key(key)
                ),
                None,
            )
            if op != "history" and active:
                key = active
            if op == "request" and key not in items:
                items[key] = dict(
                    at=now,
                    owners=["manager"],
                    ask="Awaiting triage",
                    goal="Record the response and evidence.",
                    events=[],
                )
            if op == "open":
                owners = list(
                    dict.fromkeys(
                        [args.role, *(s.strip() for s in args.peers.split(","))]
                    )
                )
                if len(owners) < 2 or not set(owners) <= roles.keys():
                    parser.error("Choose at least one other named session")
                if key in items:
                    parser.error(
                        f"Already recorded as {key}. Check history before replying."
                    )
                items[key] = dict(
                    at=now, owners=owners, ask=args.ask, goal=args.goal, events=[]
                )
            elif key not in items:
                parser.error("Unknown issue")
            elif op == "history":
                print(json.dumps(items[key], ensure_ascii=False, indent=2))
                return
            else:
                item = items[key]
                if item.get("closed"):
                    parser.error("Already resolved")
                event = dict(at=now, by=args.role, note=args.note)
                if op == "request":
                    if not normalized(args.note):
                        parser.error("Provide an actionable request")
                    queue = item.setdefault("requests", [])
                    duplicate = next(
                        (
                            r
                            for r in queue
                            if normalized(r["note"]) == normalized(args.note)
                        ),
                        None,
                    )
                    if args.role not in item["owners"]:
                        item["owners"].append(args.role)
                    if duplicate:
                        if args.urgent and not duplicate.get("handled"):
                            duplicate["urgent"] = True
                        result = f"Already recorded as {key} #{duplicate['id']}. No new relay."
                    else:
                        queue.append(dict(event, id=len(queue) + 1, urgent=args.urgent))
                        result = f"Queued {key} #{len(queue)} for Session Manager. No chat sent."
                elif op == "route":
                    if args.role != "manager":
                        parser.error("Session Manager coordinates dispatch")
                    targets = (
                        []
                        if args.to == "-"
                        else list(dict.fromkeys(args.to.split(",")))
                    )
                    if not set(targets) <= roles.keys():
                        parser.error("Unknown recipient")
                    batch = [r for r in pending(item) if r["id"] <= args.through]
                    if not batch or batch[-1]["id"] != args.through:
                        parser.error(
                            "Read pending numbers with brief manager before routing"
                        )
                    if (
                        targets
                        and item["owners"][0] == "manager"
                        and item["ask"] == "Awaiting triage"
                    ):
                        item["owners"].remove("manager")
                        item["owners"] = [targets[0]] + [
                            r for r in item["owners"] if r != targets[0]
                        ]
                        item["ask"] = args.note
                    for target in targets:
                        if target not in item["owners"]:
                            item["owners"].append(target)
                    for r in batch:
                        r["handled"] = now
                    item.setdefault("routes", []).append(
                        dict(event, to=targets, read={}, ids=[r["id"] for r in batch])
                    )
                    result = f"Filed {len(batch)} request(s) in {key}. Local recipients: {', '.join(targets) or 'none'}."
                elif op == "close":
                    if pending(item):
                        parser.error("Resolve outstanding requests before closure")
                    if args.role not in (item["owners"][0], "manager"):
                        parser.error("Only the lead or manager records closure")
                    item["closed"] = event
                else:
                    if args.role not in item["owners"]:
                        item["owners"].append(args.role)
                    item["events"].append(event)
        view = render(roles, state)
        if op:
            write(STATE, json.dumps(state, ensure_ascii=False, indent=2) + "\n")
        if not BOARD.exists() or BOARD.read_text() != view:
            write(BOARD, view)
        if op:
            print(result or f"Recorded {op} for {args.role}")
        else:
            print(view, end="")


if __name__ == "__main__":
    main()
