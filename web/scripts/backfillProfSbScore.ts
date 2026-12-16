/**
 * Пересчитывает profSbScore для уже сохранённых анкет (screening step4 и ПРОФ СБ education).
 *
 * Запуск из `web`: `npx tsx scripts/backfillProfSbScore.ts [--dry-run]`
 */
import { Prisma } from "../src/generated/prisma/client";

import { extractStep4DataFromProfAnswers } from "../src/lib/profSbEducation/buildProfSbEducationQuestionnaireBlocks";
import { computeProfSbScoreFromStep4 } from "../src/lib/profSb/computeProfSbScoreFromStep4";
import type { Step4Data } from "../src/lib/step4/step4Types";
import { prisma } from "../src/lib/prisma";

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  let screeningUpdated = 0;
  let profSbUpdated = 0;

  const screeningRows = await prisma.screeningSubmission.findMany({
    where: { step4Data: { not: Prisma.DbNull } },
    select: { sessionId: true, step4Data: true, consentRecordedAt: true },
  });

  for (const row of screeningRows) {
    const step4 = row.step4Data as Step4Data;
    const next = computeProfSbScoreFromStep4(step4, row.consentRecordedAt);
    if (!dryRun) {
      await prisma.screeningSubmission.update({
        where: { sessionId: row.sessionId },
        data: { profSbScore: next as unknown as Prisma.InputJsonValue },
      });
    }
    screeningUpdated += 1;
  }

  const profRows = await prisma.profSbEducationSubmission.findMany({
    select: { sessionId: true, answers: true, consentRecordedAt: true },
  });

  for (const row of profRows) {
    const step4 = extractStep4DataFromProfAnswers(row.answers as Record<string, unknown>);
    if (step4 === undefined) {
      continue;
    }
    const next = computeProfSbScoreFromStep4(step4 as Step4Data, row.consentRecordedAt);
    if (!dryRun) {
      await prisma.profSbEducationSubmission.update({
        where: { sessionId: row.sessionId },
        data: { profSbScore: next as unknown as Prisma.InputJsonValue },
      });
    }
    profSbUpdated += 1;
  }

  console.log(
    dryRun
      ? `[dry-run] would update screening=${screeningUpdated}, prof_sb_education=${profSbUpdated}`
      : `updated screening=${screeningUpdated}, prof_sb_education=${profSbUpdated}`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });