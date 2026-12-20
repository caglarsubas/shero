import type { Evidence } from "../contracts/report";
import { reflection } from "../domain/report";

export const reportVersion = "synthetic-reflection-v2";
export type ReportProvider = (evidence: Evidence[]) => Promise<unknown>;

// Receives only authorized citations, never a profile, transcript or route.
export const draftReflection: ReportProvider = async (evidence) =>
  reflection(evidence);
