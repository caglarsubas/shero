export const day = 86400000;

export function access(a: {
  invited: boolean;
  capacity: boolean;
  account_control: boolean;
  adult: boolean | null;
  area: string | null;
  processing: boolean;
  suspended: boolean;
}) {
  const admitted = a.invited && a.capacity;
  return {
    admitted,
    can_interview:
      admitted &&
      a.account_control &&
      a.adult === true &&
      a.area === "dc" &&
      a.processing &&
      !a.suspended,
    can_waitlist:
      a.adult === true && !a.suspended && (!admitted || a.area === "outside"),
  };
}

export function searchState(
  now: Date,
  paused: boolean,
  eligible: boolean,
  waiting?: {
    reconfirmed_at: Date | null;
    waiting_since: Date;
    next_review_at: Date | null;
  },
) {
  const fresh =
    waiting?.reconfirmed_at &&
    now.getTime() - waiting.reconfirmed_at.getTime() < 7 * day;
  return {
    search: paused
      ? "paused"
      : !waiting || !eligible
        ? "setup"
        : fresh
          ? "looking"
          : "reconfirm",
    next_review_at:
      !paused &&
      eligible &&
      waiting?.next_review_at &&
      waiting.next_review_at > now
        ? waiting.next_review_at.toISOString()
        : null,
    time_zone: "America/New_York",
    waiting_fixture: Boolean(waiting),
    escalated: Boolean(
      eligible &&
      !paused &&
      waiting &&
      now.getTime() - waiting.waiting_since.getTime() >= 14 * day,
    ),
  };
}
