import type { Plan } from "./joint-allocation";
import type { Release } from "./standby-schedule";
import type { Reservation } from "./arrival-reservations";
import type { LossScore } from "./async-risk";
import type { Proposal, Reply, Request } from "./renewal";
import type { Load } from "./async-renewal";

export const teamSize = 4;
export const shifts = [
  { start: 0, review: 450, end: 480 },
  { start: 1440, review: 1890, end: 1920 },
  { start: 2820, review: 2865, end: 2880 },
] as const;
export const sharedRules = {
  local: {
    carry: true,
    split: true,
    priority: true,
    model: "repeat",
    limit: "balanced",
  },
  singleShift: {
    carry: false,
    split: false,
    priority: false,
    model: "repeat",
    limit: "balanced",
  },
  together: {
    carry: true,
    split: false,
    priority: false,
    model: "repeat",
    limit: "balanced",
  },
  split: {
    carry: true,
    split: true,
    priority: false,
    model: "repeat",
    limit: "balanced",
  },
  priority: {
    carry: true,
    split: true,
    priority: true,
    model: "repeat",
    limit: "balanced",
  },
  priorRisk: {
    carry: true,
    split: true,
    priority: true,
    model: "prior",
    limit: "balanced",
  },
  unrestricted: {
    carry: true,
    split: true,
    priority: true,
    model: "repeat",
    limit: null,
  },
  conservative: {
    carry: true,
    split: true,
    priority: true,
    model: "repeat",
    limit: "conservative",
  },
} as const;
export type SharedRule = keyof typeof sharedRules;
export type ReviewPart = {
  shift: number;
  start: number;
  finish: number;
  ids: number[];
};
export type DeskTicket = Proposal & {
  pool: number;
  due: number;
  arrival: number;
  partnerArrival?: number;
  partnerLimited?: boolean;
  oneWindow: boolean;
  denials: number;
  prior: number;
  risk: LossScore;
  setup: number;
  reserve: number;
  sent?: number;
  events: { id: number; at: number | null; answer: Reply["answer"] }[];
  lapse?: number;
  parts: ReviewPart[];
  status:
    | "risk"
    | "workload"
    | "incomplete"
    | "approved"
    | NonNullable<Request["withheld"]>;
};
export type TeamWeek = {
  week: number;
  load: Load;
  weekly: number;
  available: number;
  shiftCaps: number[];
  minutes: number[];
  tickets: DeskTicket[];
  reservation?: Reservation;
  releases?: Release[];
  joint?: Plan;
};
