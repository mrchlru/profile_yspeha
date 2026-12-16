import { prisma } from "@/lib/prisma";

export type ReportJobKind =
  | "audit"
  | "screening"
  | "attestation"
  | "specialist_screening"
  | "burnout_post"
  | "prof_sb_post"
  | "position_fit";

/**
 * Ставит задание в очередь (идемпотентно по kind+sessionId).
 */
export async function enqueueReportJob(input: {
  kind: ReportJobKind;
  sessionId: string;
  payload?: unknown;
}): Promise<string> {
  const row = await prisma.reportJob.upsert({
    where: {
      kind_sessionId: {
        kind: input.kind,
        sessionId: input.sessionId,
      },
    },
    create: {
      kind: input.kind,
      sessionId: input.sessionId,
      payload: input.payload === undefined ? undefined : (input.payload as object),
      status: "pending",
      runAfter: new Date(),
    },
    update: {},
    select: { id: true },
  });
  return row.id;
}
