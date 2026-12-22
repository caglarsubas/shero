"""Local Developer receipts. The web listeners have no status write route."""

import os

if __package__:
    from .notify import destination
    from .publish import FEATURES, ORDER, ROADMAP, TYPES, exclusive, records
    from .reader import read_workbook
    from .team import PROPOSALS, now
else:
    from notify import destination
    from publish import FEATURES, ORDER, ROADMAP, TYPES, exclusive, records
    from reader import read_workbook
    from team import PROPOSALS, now


def approval(db, number):
    row = db.execute(PROPOSALS + """ WHERE p.id=? AND r.decision='approved'
        AND r.reviewer='GPT-Astra' AND r.model='gpt-6.3-astra'""", (number,)).fetchone()
    if row is None:
        raise ValueError("No matching approved proposal.")
    # Keep the original CLI receipt fields for milestone checks.
    warning = db.execute("SELECT wake_warning FROM developer_notifications WHERE proposal=?",
                         (number,)).fetchone()
    return dict(row, decision=row["status"], wakeWarning=warning[0] if warning else None)


def priority(sheets, item, ids):
    """Capture the actual saved order at the time Developer confirms its decision."""
    name, tab, key, *_ = TYPES[item["kind"]]
    rows = [r for r in records(sheets, name) if r.get("Proposal ID") == item["id"]]
    if (len(rows) != 1 or f"{tab}:{rows[0][key]}" != item["publishedTarget"]
            or rows[0].get("Added by") != item["author"] or rows[0].get("Approved by") != "GPT-Astra"):
        raise ValueError("Confirm the published row, proposal ID and attribution in the saved workbook.")
    if name in (ROADMAP, FEATURES):
        if ids != [rows[0]["Roadmap ID"]]:
            raise ValueError("Use the roadmap ID saved on this row.")
    order = records(sheets, ORDER)
    ranks = {r["Roadmap ID"]: r for r in order}
    if (len(ranks) != len(order) or {r["Dev. rank"] for r in order} != set(range(1, len(order) + 1))
            or not ids or len(set(ids)) != len(ids) or any(i not in ranks for i in ids)):
        raise ValueError("Check roadmap IDs and the saved development order.")
    for key in ids:
        reason = ranks[key].get("Rank rationale or open question")
        if not reason or reason == "Added at the end pending development prioritization.":
            raise ValueError("Save a ranking rationale in Development order before confirming the rank.")
    return ", ".join(f"#{ranks[key]['Dev. rank']} · {key}"
                     for key in sorted(ids, key=lambda k: ranks[k]["Dev. rank"]))


def report(team, book, number, *, ack=False, evaluate=None, rank=None):
    """Do not infer acknowledgment from ordinary reads or ranking from publication."""
    with team.connect() as db:
        item = approval(db, number)
    if not ack and evaluate is None and rank is None:
        return item
    if os.environ.get("CODEX_THREAD_ID") != destination(team.home):
        raise PermissionError("Only the configured Developer thread can record progress.")
    if sum([ack, evaluate is not None, rank is not None]) != 1:
        raise ValueError("Record one Developer action at a time.")
    if rank is not None:
        if item["developerEvaluatedAt"] is None:
            raise ValueError("Record the evaluation before ranking.")
        if not item["publishedTarget"]:
            raise ValueError("Wait for the workbook publisher before recording the final rank.")
        with exclusive(book, team.home) as data:
            sheets = {s["name"]: s for s in read_workbook(data)}
            label = priority(sheets, item, rank)
            with team.connect(True) as db:
                db.execute("""UPDATE developer_progress SET ranked=max(?,evaluated),priority=?
                    WHERE proposal=? AND evaluated IS NOT NULL AND ranked IS NULL""", (now(), label, number))
                result = approval(db, number)
                if result["developerRank"] != label:
                    raise ValueError("A different initial rank is already recorded. Check the saved order.")
                return result
    with team.connect(True) as db:
        item = approval(db, number)
        if ack:
            # Under the milestone fallback, opening and explicitly accepting
            # the proposal may be the first direct evidence of receipt.
            stamp = max(now(), item["reviewed"])
            db.execute("""INSERT INTO developer_progress(proposal,received,acknowledged) VALUES(?,?,?)
                ON CONFLICT(proposal) DO UPDATE SET acknowledged=max(received,excluded.acknowledged)
                WHERE acknowledged IS NULL""", (number, stamp, stamp))
        else:
            if item["developerAcknowledgedAt"] is None:
                raise ValueError("Acknowledge this proposal before recording an evaluation.")
            summary = evaluate.strip()
            if not 1 <= len(summary) <= 1000 or not summary.isprintable():
                raise ValueError("Use a single team-visible evaluation of 1 to 1,000 characters.")
            if item["developerEvaluation"] not in (None, summary):
                raise ValueError("A different evaluation has already been recorded.")
            db.execute("""UPDATE developer_progress SET evaluated=max(?,acknowledged),evaluation=?
                WHERE proposal=? AND evaluated IS NULL""", (now(), summary, number))
        return approval(db, number)
