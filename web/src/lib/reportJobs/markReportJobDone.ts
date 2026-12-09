import { prisma } from "@/lib/prisma";
import type { ReportJobKind } from "@/lib/reportJobs/enqueueReportJob";

/**
 * Помечает задание отчёта выполненным (после успешного пайплайна).
 */
export async function markReportJobDone(input: {
  kind: ReportJobKind;
  sessionId: string;
}): Promise<void> {
  await prisma.reportJob.updateMany({
    where: {
      kind: input.kind,
      sessionId: input.sessionId,
      status: { in: ["pending", "running"] },
    },
    data: {
      status: "done",
      lockedAt: null,
      lastError: null,
    },
  });
}
