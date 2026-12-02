export type ConsistencyIssueSeverity = "blocker" | "warning";

export type ConsistencyAuditIssue = {
  issue_id: string;
  location: string;
  quote: string;
  fix_hint: string;
  severity: ConsistencyIssueSeverity;
};

export type ConsistencyAuditV1 = {
  ok: boolean;
  issues: ReadonlyArray<ConsistencyAuditIssue>;
};