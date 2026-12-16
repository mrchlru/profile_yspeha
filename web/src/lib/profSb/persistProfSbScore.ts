import { Prisma } from "@/generated/prisma/client";

import { computeProfSbScoreFromStep4 } from "@/lib/profSb/computeProfSbScoreFromStep4";
import type { ProfSbScoreSnapshot } from "@/lib/profSb/profSbScoreTypes";
import { prisma } from "@/lib/prisma";
import type { Step4Data } from "@/lib/step4/step4Types";

/**
 * Пересчитывает и сохраняет `profSbScore` для скрининга.
 */
export async function persistProfSbScoreForScreening(input: {
  sessionId: string;
  step4: Step4Data;
  filledAt: Date;
}): Promise<ProfSbScoreSnapshot> {
  const snapshot = computeProfSbScoreFromStep4(input.step4, input.filledAt);
  await prisma.screeningSubmission.updateMany({
    where: { sessionId: input.sessionId },
    data: { profSbScore: snapshot as unknown as Prisma.InputJsonValue },
  });
  return snapshot;
}

/**
 * Пересчитывает и сохраняет `profSbScore` для анкеты ПРОФ СБ.
 */
export async function persistProfSbScoreForProfEducation(input: {
  sessionId: string;
  step4: Step4Data;
  filledAt: Date;
}): Promise<ProfSbScoreSnapshot> {
  const snapshot = computeProfSbScoreFromStep4(input.step4, input.filledAt);
  await prisma.profSbEducationSubmission.updateMany({
    where: { sessionId: input.sessionId },
    data: { profSbScore: snapshot as unknown as Prisma.InputJsonValue },
  });
  return snapshot;
}