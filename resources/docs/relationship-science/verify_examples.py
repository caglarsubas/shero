"""Check the arithmetic of the M1d and M1e examples. No offer selection or replay."""
from pathlib import Path

HERE = Path(__file__).resolve().parent
PEOPLE = 'ABCD'


def require(value, label):
    if not value:
        raise ValueError(label)


def table_rows(filename, section=None):
    rows = []
    body = (HERE / filename).read_text()
    if section:
        body = body.split('## ' + section, 1)[1].split('\n## ', 1)[0]
    for line in body.splitlines():
        if not line.startswith('|'):
            continue
        cells = [v.strip() for v in line.split('|')[1:-1]]
        if cells[0] not in ('Person', 'Pairing') and not cells[0].startswith('---'):
            rows.append(cells)
    return rows


def verify_m1d(section, people):
    rows = table_rows('m1d.md', section)
    n = len(people)
    require(len(rows) == n + 3, 'M1d tables')
    days = {name: day for name, day, _ in rows[:n]}
    accepted = {name: choices.split(' or ') for name, _, choices in rows[:n]}
    for label, reported, _ in rows[n:]:
        agreements = {}
        pairs = label.split(' and ')
        require(sorted(''.join(pairs)) == list(people), label)
        for a, b in pairs:
            agreements[a] = 3 + int(days[b] in accepted[a])
            agreements[b] = 3 + int(days[a] in accepted[b])
        actual = [agreements[name] for name in people]
        require(actual == [int(x) for x in reported.split(', ')], label)
        print('M1d', label, 'agreements', actual)


def verify_m1e():
    rows = table_rows('m1e.md', 'Two cases with identical totals')
    require(len(rows) == 8, 'M1e tables')
    weights = (4, 3, 1, 2)
    wait = dict(zip(PEOPLE, 'BADC'))
    alternative = dict(zip(PEOPLE, 'CDAB'))
    for label, col, expected in [('trade-off', 1, ['A', 'D']), ('control', 3, [])]:
        facts = {row[0]: row[col].split() for row in rows[:4]}
        wants = {row[0]: row[col + 1].split() for row in rows[:4]}
        for answers in [*facts.values(), *wants.values()]:
            require(len(answers) == len(weights) and set(answers[:3]) <= {'Y', 'N'}
                    and answers[3] in ('Mon', 'Tue', 'Wed'), (label, answers))
        gains, losses, dropped = [], [], []
        for name, before, after, *_ in rows[4:]:
            matches = [[x == y for x, y in zip(wants[name], facts[partner])]
                       for partner in (wait[name], alternative[name])]
            scores = [sum(w for hit, w in zip(m, weights) if hit) for m in matches]
            require(scores == [int(before), int(after)], (label, name, scores))
            if scores[1] > scores[0]:
                gains.append(name)
            if scores[1] < scores[0]:
                losses.append(name)
            if matches[0][0] and not matches[1][0]:
                dropped.append(name)
        require(gains == ['A'] and not losses and dropped == expected, label)
        require(not any(alternative[i] in gains for i in gains), 'two strict gains in one pair')
        print('M1e', label, 'higher total', gains, 'lost top preference', dropped)


if __name__ == '__main__':
    verify_m1d('Four-person case', 'ABCD')
    verify_m1d('Six-person case', 'ABCDEF')
    verify_m1e()
