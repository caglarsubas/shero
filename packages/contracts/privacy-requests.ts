export type PrivacyTopic = "records" | "profile" | "contact";
export type PrivacyRequest = {
  id: string;
  kind: "correction" | "access";
  topic: PrivacyTopic;
  revision: number;
  status: "received" | "reviewing" | "resolved";
  requested_at: string;
  due_at: string;
  overdue: boolean;
  resolved_at: string | null;
  resolution: "review_details" | "verify_contact" | "download_copy" | null;
};
export type PrivacyQueue = { requests: PrivacyRequest[] };
