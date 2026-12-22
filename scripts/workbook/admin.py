"""Local-only workbook administration. No HTTP routes call this module."""
import argparse
import json
import os

from server import BOOK, Workbook
from team import HOME, LOCAL, REMOTE, Team


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    approval = commands.add_parser("approval", help="Read one approved proposal and its evaluation")
    approval.add_argument("id", type=int)
    progress = approval.add_mutually_exclusive_group()
    progress.add_argument("--ack", action="store_true", help="Developer acknowledges this approval")
    progress.add_argument("--evaluate", metavar="SUMMARY", help="Record Developer's team-visible assessment")
    progress.add_argument("--rank", nargs="+", metavar="ROADMAP_ID", help="Confirm saved development priority")
    commands.add_parser("suggest", help="Ask GPT-Astra to draft one new item for independent review")
    commands.add_parser("test-notification", help="Send Developer one delivery check without creating an item")
    reset = commands.add_parser("reset", help="Revoke a user's sessions and issue a fresh private invitation")
    reset.add_argument("member", choices=(*LOCAL, *REMOTE))
    args = parser.parse_args()
    os.umask(0o077)
    if args.command == "test-notification":
        from notify import send_test
        code, warning = send_test(HOME)
        print(f"Queued {code} for Developer." + (" Wake pending." if warning else ""))
        return
    team = Team()
    if args.command == "approval":
        from developer import report
        try:
            receipt = report(team, BOOK, args.id, ack=args.ack, evaluate=args.evaluate, rank=args.rank)
        except (ValueError, OSError) as exc:
            raise SystemExit(str(exc)) from exc
        print(json.dumps(receipt, indent=2, ensure_ascii=False))
    elif args.command == "suggest":
        from astra import suggest
        team.suggest(Workbook(BOOK), suggest)
        print("Astra's proposed item is in the review queue.")
    else:
        origin = "http://localhost:3211"
        if args.member in REMOTE:
            live = HOME / "team-url.txt"
            if not live.exists():
                raise SystemExit("Start team sharing before reissuing a remote invitation.")
            origin = live.read_text().strip()
        team.invite(args.member, origin, reset=True)
        print(f"New private invitation saved in {team.card(args.member)}")


if __name__ == "__main__":
    main()
