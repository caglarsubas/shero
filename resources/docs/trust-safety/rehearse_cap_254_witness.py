"""CAP-254. Offline fictional privilege and freshness checks, no Shero imports.

The external review record, policy history and service identities are fixtures.
The steps serialize in one process. No real access, clock or durability test.
"""

from collections import deque
from contextlib import closing
from dataclasses import dataclass
import json

from rehearse_cap_254_cutover import (
    FIRST,
    NEXT,
    Model,
    Isolated,
    blocked,
    check,
    finish,
    read,
    require,
)
from rehearse_cap_254_rollback import Guarded, Witness, load_isolated, save_pair, seed


# These edges are supplied by the test, never discovered on a real system.
ROLES = {
    "restore-operator": ("restore-group",),
    "restore-group": ("restore-pair",),
    "recovery-desk": ("backup-maintainer",),
    "backup-maintainer": ("rewind-witness",),
    "publisher": ("replace-verifier",),
    "directory": ("reset-checkpoint",),
    "custodian": ("read-witness",),
    "auditor": ("read-policy",),
    "restore-job": ("restore-pair",),
    "support-recovery": ("read-policy",),
}
PRINCIPALS = ("restore-operator", "custodian", "auditor", "restore-job", "support-recovery")
FORBIDDEN = {
    "rewind-witness",
    "reset-checkpoint",
    "replace-verifier",
    "change-retention",
    "replace-source-list",
    "override-switch",
}
SOURCE = ("DC", "exit-stream", "witness-1", 7)
KNOWN_TARGETS = set(ROLES) | FORBIDDEN | {"restore-pair", "read-witness", "read-policy"}


def paths(graph, actor):
    known = {actor: (actor,)}
    queue = deque([actor])
    while queue:
        current = queue.popleft()
        for child in graph.get(current, ()):
            if child not in known:
                known[child] = known[current] + (child,)
                queue.append(child)
    return known


def conflicts(graph):
    # No single actor in the declared roster may exercise a protected action.
    return [
        path
        for actor in PRINCIPALS
        for action, path in paths(graph, actor).items()
        if action in FORBIDDEN
    ]


@dataclass(frozen=True)
class Reply:
    request: tuple
    source: tuple
    events: tuple


class Review:
    """Outside the simulated database and witness restore permissions.

    The event tuple stands in for a protected version and exact binding.
    A real verifier needs independent evidence for these inputs.
    """

    def __init__(self):
        self.policies = [ROLES.copy()]
        self.reviewed = 1
        self.accepted = ()
        self.readable = self.writable = True
        self.target = "candidate-1"
        self.serial = 0
        self.clock = self.round_trip = 0
        self.incident = False
        self.denials = []

    def grant(self, edge=None):
        graph = ROLES.copy()
        if edge:
            graph["restore-group"] += (edge,)
        self.policies.append(graph)

    def context(self):
        return (self.target, len(self.policies), len(self.accepted))

    def verify(self, witness):
        try:
            require(self.readable, "checkpoint-unavailable")
            require(self.policies, "policy-coverage")
            policy = self.policies[-1]
            require(
                set(policy) == set(ROLES)
                and all(set(targets) <= KNOWN_TARGETS for targets in policy.values()),
                "policy-coverage",
            )
            require(not conflicts(policy), "shared-authority")
            self.serial += 1
            request = (self.serial, self.target, witness.head()[0])
            start = self.clock
            reply = witness.respond(request)
            self.clock += self.round_trip
            require(reply.request == request, "wrong-request")
            require(reply.source == SOURCE, "wrong-source")
            # Verifier clock. Two fictional ticks are never a production TTL.
            require(0 <= self.clock - start < 2, "invalid-elapsed-time")
            require(len(reply.events) == len(self.accepted), "checkpoint-position")
            require(reply.events == self.accepted, "checkpoint-binding")
            require(
                not self.incident and len(self.policies) == self.reviewed and policy == ROLES,
                "review-required",
            )
            return reply.events
        except Isolated as error:
            self.incident = True
            self.denials.append(str(error))
            raise

    def advance(self, previous, events):
        require(self.writable and self.readable, "checkpoint-write-unavailable")
        require(
            previous == self.accepted
            and len(events) == len(previous) + 1
            and events[:-1] == previous,
            "stale-append",
        )
        self.accepted = events


class MeasuredWitness(Witness):
    # Override the prior model's manually assigned freshness flag entirely.
    def __init__(self, review, head):
        self.review, self.head = review, head
        self.events = ()
        self.source = SOURCE
        self.online = True
        self.replay = self.last = None

    def respond(self, request):
        require(self.online, "witness-unavailable")
        self.last = self.replay or Reply(request, self.source, self.events)
        return self.last

    def snapshot(self):
        return self.review.verify(self)

    def append(self, change):
        before = self.snapshot()
        draft = Witness()
        draft.events = before
        result = change(draft)
        if draft.events != before:
            # Synchronous serialized fixture. An uncertain real append needs
            # lookup and reconciliation before either side can claim success.
            self.review.advance(before, draft.events)
            self.events = draft.events
        return result

    def register(self, request):
        return self.append(lambda draft: draft.register(request))

    def seal(self, row, ledger):
        self.append(lambda draft: draft.seal(row, ledger))


class Candidate(Guarded):
    def __init__(self):
        super().__init__()
        self.review = Review()
        self.witness = MeasuredWitness(self.review, self.head)
        self.ticket = None
        self.replay_context = None

    def prepare(self):
        self.ticket = self.replay_context = None
        before = self.review.context()
        super().prepare()
        require(before == self.review.context(), "replay-context-changed")
        self.replay_context = before

    def verify(self):
        self.ticket = None
        super().verify()
        require(self.review.context() == self.replay_context, "replay-context-changed")
        self.ticket = self.review.context()

    def switch(self):
        ticket, self.ticket = self.ticket, None
        require(ticket is not None, "no-verification")
        self.witness.snapshot()
        require(ticket == self.review.context(), "verification-changed")
        super().switch()


def two_exits(m):
    seed(m)
    old = save_pair(m), m.witness.events
    check(m.confirm(NEXT) == "R-cut", "latest exit missing")
    check(len(m.review.accepted) == 4, "incomplete protected history")
    return old


def local_agreement(m):
    # Counterfactual check with only the records available inside the restore.
    head, ledger = Model.proof(m)
    local = Witness()
    local.events = m.witness.events
    local.compare(ledger)
    return head[1]


def simulated_restore(m, saved):
    rights = paths(m.review.policies[-1], "restore-operator")
    require("restore-pair" in rights, "restore-denied")
    load_isolated(m, saved[0])
    require("rewind-witness" in rights, "witness-restore-denied")
    m.witness.events = saved[1]


def check_stop(m, reason):
    blocked(m.recover, reason)
    blocked(lambda: m.status(NEXT), reason)
    check(not m.access("E", m.head()[0]) and m.head()[3] == "isolated", "premature access")
    check(not read(m.candidate, "SELECT * FROM applied"), "replayed before proof")
    return reason


def shared_admin():
    with closing(Candidate()) as m:
        old = two_exits(m)
        archive = save_pair(m), m.witness.events
        m.lose_primary()
        m.review.grant("recovery-desk")
        (path,) = conflicts(m.review.policies[-1])
        simulated_restore(m, old)
        count = local_agreement(m)
        check(count == 1, "old copies did not agree")
        results = dict(
            effective_path=path,
            locally_agreed_exits=count,
            witness_events=len(m.witness.events),
            protected_events=len(m.review.accepted),
            first_stop=check_stop(m, "shared-authority"),
        )
        m.review.grant()  # Revoke the inherited right, leaving the bad history.
        results["after_revocation"] = check_stop(m, "checkpoint-position")
        # Separate fixture archive supplies the data, never the checkpoint.
        load_isolated(m, archive[0])
        m.witness.events = archive[1]
        results["after_archive"] = check_stop(m, "review-required")
        check(m.review.denials and m.review.incident, "incident lost")
        results["final_route"] = m.head()[3]
        results["incident_open"] = m.review.incident
        return results


def permissions():
    outcomes = {}
    with closing(Candidate()) as m:
        old = two_exits(m)
        m.lose_primary()
        outcomes["separate-administrators"] = blocked(
            lambda: simulated_restore(m, old), "witness-restore-denied"
        )
        check(len(m.witness.snapshot()) == 4, "witness changed")
        outcomes["older-pair"] = check_stop(m, "witness-length")

    for edge in (
        "rewind-witness",
        "directory",
        "publisher",
        "change-retention",
        "replace-source-list",
        "override-switch",
    ):
        with closing(Candidate()) as m:
            two_exits(m)
            m.lose_primary()
            m.review.grant(edge)
            (path,) = conflicts(m.review.policies[-1])
            outcomes[path[-1]] = check_stop(m, "shared-authority")
    with closing(Candidate()) as m:
        two_exits(m)
        m.lose_primary()
        m.review.grant("recovery-desk")
        m.review.grant()  # The grant disappeared before the first inspection.
        check(not conflicts(m.review.policies[-1]), "unexpected current privilege")
        outcomes["temporary-grant"] = check_stop(m, "review-required")
    for fault, reason in (
        ("missing-role", "policy-coverage"),
        ("unknown-target", "policy-coverage"),
        ("missing-membership", "review-required"),
        ("service-delegation", "shared-authority"),
    ):
        with closing(Candidate()) as m:
            two_exits(m)
            m.lose_primary()
            graph = m.review.policies[-1]
            if fault == "missing-role":
                graph.pop("recovery-desk")
            elif fault == "unknown-target":
                graph["support-recovery"] += ("unlisted-group",)
            elif fault == "missing-membership":
                graph["restore-operator"] = ()
            else:
                graph["restore-job"] += ("publisher",)
            outcomes[fault] = check_stop(m, reason)
    return outcomes


def cutover_faults():
    outcomes = {}
    for fault, reason in (
        ("old-reply-current-content", "wrong-request"),
        ("fresh-reply-old-content", "checkpoint-position"),
        ("same-position-substitution", "checkpoint-binding"),
        ("different-witness", "wrong-source"),
        ("retired-source-generation", "wrong-source"),
        ("expired-at-boundary", "invalid-elapsed-time"),
        ("clock-regression", "invalid-elapsed-time"),
        ("unreachable-witness", "witness-unavailable"),
        ("unreachable-checkpoint", "checkpoint-unavailable"),
        ("changed-candidate", "verification-changed"),
        ("new-reservation", "verification-changed"),
        ("changed-privileges", "shared-authority"),
    ):
        with closing(Candidate()) as m:
            if fault == "new-reservation":
                seed(m)
            else:
                _, old = two_exits(m)
            m.lose_primary()
            m.prepare()
            m.verify()
            verified_head = m.head()
            w, review = m.witness, m.review
            if fault == "old-reply-current-content":
                w.replay = w.last
            elif fault == "fresh-reply-old-content":
                w.events = old
            elif fault == "same-position-substitution":
                revised = (2, *NEXT[:-1], "voice")
                w.events = old + (("reserved", revised), ("committed", revised))
            elif fault == "different-witness":
                w.source = (*SOURCE[:2], "witness-2", SOURCE[-1])
            elif fault == "retired-source-generation":
                w.source = (*SOURCE[:-1], SOURCE[-1] - 1)
            elif fault == "expired-at-boundary":
                review.round_trip = 2
            elif fault == "clock-regression":
                review.round_trip = -1
            elif fault == "unreachable-witness":
                w.online = False
            elif fault == "unreachable-checkpoint":
                review.readable = False
            elif fault == "changed-candidate":
                review.target = "candidate-2"
            elif fault == "new-reservation":
                m.reserve("exit-service", NEXT)
            elif fault == "changed-privileges":
                review.grant("recovery-desk")
            outcomes[fault] = blocked(m.switch, reason)
            blocked(m.switch, "no-verification")
            check(
                m.head() == verified_head and m.head()[3] == "isolated", "switched with stale proof"
            )
            check(not m.access("E", m.head()[0]), "access restored")
    return outcomes


def writes():
    results = {}
    for step in ("reserve", "commit"):
        with closing(Candidate()) as m:
            seed(m)
            if step == "commit":
                row = m.reserve("exit-service", NEXT)
                m.decide(row)
            m.review.writable = False
            before = (m.witness.events, save_pair(m), m.review.accepted)
            action = (lambda: m.confirm(NEXT)) if step == "reserve" else (lambda: m.seal(row))
            results[step] = blocked(action, "checkpoint-write-unavailable")
            check(before == (m.witness.events, save_pair(m), m.review.accepted), "partial append")
            check(
                len(read(m.primary, "SELECT * FROM ordinary WHERE subject='E'")) == 6, "early removal"
            )
            if step == "commit":
                blocked(lambda: m.status(NEXT), "open-intent")
                check(not m.access("E", 1), "ordinary access during uncertainty")
            else:
                check(m.status(NEXT) is None, "premature receipt")
    with closing(Candidate()) as m:
        _, stale = two_exits(m)
        current = m.review.accepted
        results["stale-writer"] = blocked(
            lambda: m.review.advance(stale, stale + (current[2],)), "stale-append"
        )
        check(current == m.review.accepted, "older append succeeded")
    return results


def clean_recovery():
    # Distinct run with no privilege overlap. No simulated human clearance.
    with closing(Candidate()) as m:
        two_exits(m)
        m.review.round_trip = 1
        m.lose_primary()
        m.recover()
        finish(m)
        results = {
            "receipts": [m.status(FIRST), m.status(NEXT)],
            "pending_jobs": len(read(m.candidate, "SELECT * FROM jobs")),
            "ordinary_subjects": [
                s for s, in read(m.candidate, "SELECT DISTINCT subject FROM ordinary")
            ],
            "reuse_switch": blocked(m.switch, "no-verification"),
        }
        # A later loss of independence must also stop ordinary access.
        m.review.grant("recovery-desk")
        check(not m.access("B", m.head()[0]), "continued access after privilege change")
        results["later_role_change"] = blocked(lambda: m.status(NEXT), "shared-authority")
        return results


def changed_between_checks():
    with closing(Candidate()) as m:
        two_exits(m)
        m.lose_primary()
        m.prepare()
        m.review.target = "candidate-2"
        stop = blocked(m.verify, "replay-context-changed")
        blocked(m.switch, "no-verification")
        check(m.head()[3] == "isolated", "changed candidate activated")
        return stop


def blind_control():
    # Intentionally let one actor also corrupt the protected review inputs.
    # No available comparison can then certify the missing exit.
    views = []
    for rewound in (False, True):
        with closing(Candidate()) as m:
            seed(m)
            old = save_pair(m), m.witness.events
            initial_policies = list(m.review.policies)
            if rewound:
                check(m.confirm(NEXT) == "R-cut", "missing positive control")
            m.lose_primary()
            if rewound:
                m.review.grant("recovery-desk")
                simulated_restore(m, old)
                m.review.accepted = old[1]
                m.review.policies = initial_policies
            else:
                load_isolated(m, old[0])
            views.append(
                (
                    m.proof(),
                    m.witness.snapshot(),
                    m.review.accepted,
                    m.review.policies,
                    save_pair(m),
                    read(m.candidate, "SELECT * FROM ordinary ORDER BY 1,2"),
                )
            )
            check(m.head()[3] == "isolated", "blind control activated")
    check(views[0] == views[1], "comparison should have been blind")
    return {
        "same_evidence_as_no_second_exit": True,
        "detected": False,
        "activation_attempted": False,
        "required_disposition": "isolate without independent proof",
    }


def inventory_checks():
    omitted, overlaps = [], 0
    for missing in ROLES:
        with closing(Candidate()) as m:
            two_exits(m)
            m.lose_primary()
            m.review.policies[-1].pop(missing)
            check_stop(m, "policy-coverage")
            omitted.append(missing)
    for principal in PRINCIPALS:
        for action in sorted(FORBIDDEN):
            with closing(Candidate()) as m:
                two_exits(m)
                m.lose_primary()
                m.review.policies[-1][principal] += (action,)
                check_stop(m, "shared-authority")
                overlaps += 1
    return {
        "blocked_omissions": omitted,
        "principals": len(PRINCIPALS),
        "protected_actions": len(FORBIDDEN),
        "blocked_direct_conflicts": overlaps,
    }


if __name__ == "__main__":
    print(
        json.dumps(
            {
                "scope": "fictional in-memory exercise only",
                "shared_administrator": shared_admin(),
                "permissions": permissions(),
                "before_activation": cutover_faults(),
                "checkpoint_writes": writes(),
                "target_changed_before_verification": changed_between_checks(),
                "clean_recovery": clean_recovery(),
                "blind_control": blind_control(),
                "inventory_checks": inventory_checks(),
            },
            indent=2,
        )
    )
