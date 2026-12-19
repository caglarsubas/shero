export type Deletions = {
  pending: number;
  reconciled: number;
  recent: {
    receipt: string;
    requested_at: string;
    reconciled_at: string | null;
    confirmed: number;
    total: number;
    code: "LOCAL_REVIEW" | "PROCESSOR_RETRY" | null;
  }[];
};
