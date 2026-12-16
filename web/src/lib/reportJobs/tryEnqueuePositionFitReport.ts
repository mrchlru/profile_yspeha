import { normalizeAccessCode } from "@/lib/access/accessCode";
import { resolveFolderKeyForPositionFit } from "@/lib/employeeAssessmentReport/fit/runPositionFitReport";
import { enqueueReportJob } from "@/lib/reportJobs/enqueueReportJob";
import { prisma } from "@/lib/prisma";

/**
 * После submit: если у приглашения была должность — ставим расчёт fit в очередь.
 */
export async function tryEnqueuePositionFitReportAfterSubmit(input: {
  accessCode: string;
  triggerSessionId: string;
  firstName: string;
  lastName: string;
  candidateFolderKey?: string | null;
}): Promise<void> {
  const code = normalizeAccessCode(input.accessCode);
  const invite = await prisma.accessInvite.findUnique({
    where: { code },
    select: {
      positionProfileVersionId: true,
      candidateFolderKey: true,
    },
  });
  if (!invite?.positionProfileVersionId) {
    return;
  }

  const folderKey = resolveFolderKeyForPositionFit({
    firstName: input.firstName,
    lastName: input.lastName,
    candidateFolderKey: input.candidateFolderKey ?? invite.candidateFolderKey,
  });
  if (!folderKey) {
    return;
  }

  await enqueueReportJob({
    kind: "position_fit",
    sessionId: input.triggerSessionId,
    payload: {
      folderKey,
      positionProfileVersionId: invite.positionProfileVersionId,
    },
  });
}