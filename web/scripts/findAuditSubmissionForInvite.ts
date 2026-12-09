/**
 * Ищет audit_submission по коду приглашения и/или ФИО.
 *
 * Запуск на проде (с DATABASE_URL):
 *   npx tsx scripts/findAuditSubmissionForInvite.ts R96BJYWTYFP6
 *   npx tsx scripts/findAuditSubmissionForInvite.ts --last Борисова --first Людмила
 */
import "dotenv/config";

import { normalizeAccessCode } from "@/lib/access/accessCode";
import { prisma } from "@/lib/prisma";

type Cli = {
  code: string | null;
  lastName: string | null;
  firstName: string | null;
};

async function main(): Promise<void> {
  const cli = _parseArgs(process.argv.slice(2));
  if (cli.code === null && (cli.lastName === null || cli.firstName === null)) {
    throw new Error(
      "Укажите код (R96…) или пару --last Фамилия --first Имя"
    );
  }

  if (cli.code) {
    const invite = await prisma.accessInvite.findFirst({
      where: { code: cli.code },
      select: {
        code: true,
        testKind: true,
        usedAt: true,
        startedAt: true,
        createdAt: true,
        candidateFolderKey: true,
        candidateLastName: true,
        candidateFirstName: true,
        candidateMiddleName: true,
      },
    });
    console.log("invite", invite);
  }

  const orFilters = [];
  if (cli.code) {
    orFilters.push({ accessInviteCode: cli.code });
  }
  if (cli.lastName && cli.firstName) {
    orFilters.push({
      lastName: { equals: cli.lastName, mode: "insensitive" as const },
      firstName: { equals: cli.firstName, mode: "insensitive" as const },
    });
  }

  const rows = await prisma.auditSubmission.findMany({
    where: { OR: orFilters },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      sessionId: true,
      createdAt: true,
      firstName: true,
      lastName: true,
      assesseeKey: true,
      accessInviteCode: true,
      candidateFolderKey: true,
      answers: true,
      auditReport: true,
    },
  });

  console.log(`found ${String(rows.length)} audit_submission`);
  for (const row of rows) {
    const stepKeys =
      row.answers !== null && typeof row.answers === "object"
        ? Object.keys(row.answers as object).sort(
            (a, b) => Number(a) - Number(b) || a.localeCompare(b)
          )
        : [];
    console.log({
      sessionId: row.sessionId,
      createdAt: row.createdAt.toISOString(),
      name: `${row.lastName} ${row.firstName}`,
      assesseeKey: row.assesseeKey,
      accessInviteCode: row.accessInviteCode,
      candidateFolderKey: row.candidateFolderKey,
      answerSteps: stepKeys,
      answerStepCount: stepKeys.length,
      hasAuditReport: row.auditReport !== null && row.auditReport !== undefined,
    });
  }
}

function _parseArgs(argv: string[]): Cli {
  let code: string | null = null;
  let lastName: string | null = null;
  let firstName: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--last") {
      lastName = argv[i + 1] ?? null;
      i += 1;
      continue;
    }
    if (arg === "--first") {
      firstName = argv[i + 1] ?? null;
      i += 1;
      continue;
    }
    if (!arg.startsWith("-") && code === null) {
      code = normalizeAccessCode(arg);
    }
  }
  return { code, lastName, firstName };
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
