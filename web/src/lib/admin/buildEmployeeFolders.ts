import {
  EMPLOYEE_DOCUMENT_SLOTS,
  type EmployeeFolderDetail,
  type EmployeeFolderSummary,
} from "@/lib/admin/employeeFolderTypes";
import { parseCandidateBirthDate } from "@/lib/admin/buildCandidateFolderKey";
import {
  CANDIDATE_LIFECYCLE_ARCHIVED,
  CANDIDATE_LIFECYCLE_INTERVIEW,
  type CandidateFolderRecordSummary,
  type CandidateLifecycleStatus,
} from "@/lib/admin/candidateFolderTypes";
import {
  folderVisibleInResults,
  loadCandidateFolderStatusMap,
} from "@/lib/admin/candidateFolderLifecycle";
import { loadFolderArchiveMarkSet } from "@/lib/admin/folderArchiveMark";
import { candidatePositionLevelLabel } from "@/lib/admin/candidatePositionLevels";
import {
  buildCandidateDisplayName,
  matchesCandidateSearch,
  type CandidateSearchRecord,
} from "@/lib/admin/candidateSearch";
import { loadEmployeeFolderDataItems } from "@/lib/admin/loadEmployeeFolderDataItems";
import { listFolderBurnoutSessions } from "@/lib/admin/folderBurnoutSessions";
import { listFolderProfSbEducationSessions } from "@/lib/admin/folderProfSbEducationSessions";
import {
  listFolderReportSessions,
  loadLatestAuditDashboardSource,
  loadLatestAuditReportJsonForFolder,
} from "@/lib/admin/folderReportSessions";
import { listEmployeeFolderFiles } from "@/lib/admin/folderFiles";
import {
  buildEmployeeDashboardPreview,
  parseStoredAuditReportJson,
} from "@/lib/admin/buildEmployeeDashboardPreview";
import { buildEmployeeDashboardVisual } from "@/lib/admin/buildEmployeeDashboardVisual";
import { parseEmployeeFolderKey } from "@/lib/admin/employeeFolderKey";
import {
  TEST_KIND_ATTESTATION,
  TEST_KIND_BURNOUT,
  TEST_KIND_LABELS,
  TEST_KIND_PROF_SB_EDUCATION,
  TEST_KIND_SCREENING,
  TEST_KIND_SPECIALIST_SCREENING,
  isTestKind,
} from "@/lib/access/testKinds";
import { folderHasProctorReport } from "@/lib/proctor/buildProctorViolationsReport";
import { reconcileOrphanAuditFolderLinks } from "@/lib/admin/reconcileOrphanAuditFolderLinks";
import { reconcileProfSbEducationFolderLinks } from "@/lib/profSbEducation/reconcileProfSbEducationFolderLinks";
import { listFolderAttestationSessions } from "@/lib/admin/folderAttestationSessions";
import { listFolderSpecialistScreeningSessions } from "@/lib/admin/folderSpecialistScreeningSessions";
import { formatMoscowDateTime } from "@/lib/datetime/moscowTime";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type EmployeeFolderTypeFilter =
  | "all"
  | "screening"
  | "audit"
  | "burnout"
  | "attestation";

type FolderAccumulator = {
  key: string;
  displayName: string;
  hasScreening: boolean;
  hasAudit: boolean;
  hasInterview: boolean;
  hasProfSbEducation: boolean;
  hasBurnout: boolean;
  hasSpecialistScreening: boolean;
  hasAttestation: boolean;
  lastActivityAt: Date | null;
  screeningSessions: number;
  auditSessions: number;
  profSbEducationSessionCount: number;
  burnoutSessionCount: number;
  specialistScreeningSessionCount: number;
  attestationSessionCount: number;
  hasShortReport: boolean;
  hasFullReport: boolean;
  positionLevel: string | null;
  birthDate: Date | null;
  pendingInvite: boolean;
  lastName: string | null;
  firstName: string | null;
  middleName: string | null;
  inviteCode: string | null;
  /** Коды приглашений, попавшие в папку (для флага тёзок у audit:). */
  inviteCodes: Set<string>;
  lifecycleStatus: CandidateLifecycleStatus | null;
};

function _upsertFolder(
  map: Map<string, FolderAccumulator>,
  key: string,
  displayName: string,
  patch: Partial<FolderAccumulator>
): void {
  const existing = map.get(key);
  if (!existing) {
    map.set(key, {
      key,
      displayName,
      hasScreening: false,
      hasAudit: false,
      hasInterview: false,
      hasProfSbEducation: false,
      hasBurnout: false,
      hasSpecialistScreening: false,
      hasAttestation: false,
      lastActivityAt: null,
      screeningSessions: 0,
      auditSessions: 0,
      profSbEducationSessionCount: 0,
      burnoutSessionCount: 0,
      specialistScreeningSessionCount: 0,
      attestationSessionCount: 0,
      hasShortReport: false,
      hasFullReport: false,
      positionLevel: null,
      birthDate: null,
      pendingInvite: false,
      lastName: null,
      firstName: null,
      middleName: null,
      inviteCode: null,
      lifecycleStatus: null,
      ...patch,
      inviteCodes: new Set<string>(
        patch.inviteCodes ? [...patch.inviteCodes] : []
      ),
    });
    const created = map.get(key);
    if (created && patch.inviteCode) {
      created.inviteCodes.add(patch.inviteCode);
    }
    return;
  }

  const inviteCodes = new Set(existing.inviteCodes);
  if (patch.inviteCode) {
    inviteCodes.add(patch.inviteCode);
  }
  if (patch.inviteCodes) {
    for (const code of patch.inviteCodes) {
      inviteCodes.add(code);
    }
  }

  map.set(key, {
    ...existing,
    displayName: patch.displayName?.trim() ? patch.displayName : existing.displayName,
    hasScreening: existing.hasScreening || Boolean(patch.hasScreening),
    hasAudit: existing.hasAudit || Boolean(patch.hasAudit),
    hasInterview: existing.hasInterview || Boolean(patch.hasInterview),
    hasProfSbEducation: existing.hasProfSbEducation || Boolean(patch.hasProfSbEducation),
    hasBurnout: existing.hasBurnout || Boolean(patch.hasBurnout),
    hasSpecialistScreening:
      existing.hasSpecialistScreening || Boolean(patch.hasSpecialistScreening),
    hasAttestation: existing.hasAttestation || Boolean(patch.hasAttestation),
    screeningSessions: existing.screeningSessions + (patch.screeningSessions ?? 0),
    auditSessions: existing.auditSessions + (patch.auditSessions ?? 0),
    profSbEducationSessionCount:
      existing.profSbEducationSessionCount + (patch.profSbEducationSessionCount ?? 0),
    burnoutSessionCount: existing.burnoutSessionCount + (patch.burnoutSessionCount ?? 0),
    specialistScreeningSessionCount:
      existing.specialistScreeningSessionCount + (patch.specialistScreeningSessionCount ?? 0),
    attestationSessionCount:
      existing.attestationSessionCount + (patch.attestationSessionCount ?? 0),
    hasShortReport: existing.hasShortReport || Boolean(patch.hasShortReport),
    hasFullReport: existing.hasFullReport || Boolean(patch.hasFullReport),
    positionLevel: patch.positionLevel ?? existing.positionLevel,
    birthDate: patch.birthDate ?? existing.birthDate,
    pendingInvite: existing.pendingInvite || Boolean(patch.pendingInvite),
    lastName: patch.lastName ?? existing.lastName,
    firstName: patch.firstName ?? existing.firstName,
    middleName: patch.middleName ?? existing.middleName,
    inviteCode: patch.inviteCode ?? existing.inviteCode,
    inviteCodes,
    lastActivityAt:
      patch.lastActivityAt &&
      (!existing.lastActivityAt || patch.lastActivityAt > existing.lastActivityAt)
        ? patch.lastActivityAt
        : existing.lastActivityAt,
  });
}

function _toSummary(
  row: FolderAccumulator,
  lifecycleStatus: CandidateLifecycleStatus | null,
  isArchiveMarked: boolean
): EmployeeFolderSummary {
  const isArchived = row.key.startsWith("candidate:")
    ? lifecycleStatus === CANDIDATE_LIFECYCLE_ARCHIVED
    : isArchiveMarked;
  return {
    key: row.key,
    displayName: row.displayName,
    lastName: row.lastName,
    firstName: row.firstName,
    hasScreening: row.hasScreening,
    hasAudit: row.hasAudit,
    hasInterview: row.hasInterview,
    hasProfSbEducation: row.hasProfSbEducation,
    hasBurnout: row.hasBurnout,
    hasSpecialistScreening: row.hasSpecialistScreening,
    hasAttestation: row.hasAttestation,
    lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
    screeningSessions: row.screeningSessions,
    auditSessions: row.auditSessions,
    profSbEducationSessionCount: row.profSbEducationSessionCount,
    burnoutSessionCount: row.burnoutSessionCount,
    specialistScreeningSessionCount: row.specialistScreeningSessionCount,
    attestationSessionCount: row.attestationSessionCount,
    positionLevel: row.positionLevel,
    positionLevelLabel: row.positionLevel
      ? candidatePositionLevelLabel(row.positionLevel)
      : null,
    positionProfileLabel: null,
    birthDate: row.birthDate?.toISOString().slice(0, 10) ?? null,
    pendingInvite: row.pendingInvite,
    middleName: row.middleName,
    lifecycleStatus,
    isArchived,
    ...(row.key.startsWith("audit:") && row.inviteCodes.size > 1
      ? { possibleNameCollision: true }
      : {}),
  };
}

/**
 * Дополняет папку кандидата ФИО и датой из CandidateFolderRecord или из ключа папки.
 */
function _enrichFolderFromCandidateRecord(
  row: FolderAccumulator,
  record: CandidateFolderRecordSummary | undefined
): FolderAccumulator {
  if (!row.key.startsWith("candidate:")) {
    return row;
  }

  let next: FolderAccumulator = { ...row };

  if (record) {
    const recordBirth = parseCandidateBirthDate(record.birthDate);
    next = {
      ...next,
      lastName: next.lastName ?? record.lastName,
      firstName: next.firstName ?? record.firstName,
      middleName: next.middleName ?? record.middleName,
      birthDate: next.birthDate ?? recordBirth,
      displayName:
        !next.displayName.trim() || next.displayName === next.key
          ? record.displayName
          : next.displayName,
    };
  }

  if (!next.birthDate) {
    const birthFromKey = _parseBirthDateFromCandidateFolderKey(next.key);
    if (birthFromKey) {
      next.birthDate = birthFromKey;
    }
  }

  return next;
}

function _parseBirthDateFromCandidateFolderKey(key: string): Date | null {
  const match = /^candidate:[^:]+:[^:]+:(\d{4}-\d{2}-\d{2})$/.exec(key);
  if (!match) {
    return null;
  }
  return parseCandidateBirthDate(match[1]);
}

function _folderSearchRecord(row: FolderAccumulator): CandidateSearchRecord {
  return {
    code: row.inviteCode,
    lastName: row.lastName,
    firstName: row.firstName,
    middleName: row.middleName,
    birthDate: row.birthDate,
    positionLevel: row.positionLevel,
    positionLevelLabel: row.positionLevel
      ? candidatePositionLevelLabel(row.positionLevel)
      : null,
    displayName: row.displayName,
  };
}

function _matchesTypeFilter(row: FolderAccumulator, typeFilter: EmployeeFolderTypeFilter): boolean {
  if (typeFilter === "screening") {
    return row.hasScreening || row.pendingInvite || row.key.startsWith("candidate:");
  }
  if (typeFilter === "audit") {
    return row.hasAudit;
  }
  if (typeFilter === "burnout") {
    return row.hasBurnout;
  }
  if (typeFilter === "attestation") {
    return row.hasAttestation;
  }
  return true;
}

/**
 * Собирает список папок соискателей и сотрудников.
 */
export async function listEmployeeFolders(
  query?: string,
  typeFilter: EmployeeFolderTypeFilter = "all",
  archiveView = false,
  includeAllStatuses = false
): Promise<EmployeeFolderSummary[]> {
  try {
    await reconcileProfSbEducationFolderLinks();
  } catch {
    /* не блокируем список результатов */
  }
  try {
    await reconcileOrphanAuditFolderLinks();
  } catch {
    /* не блокируем список результатов */
  }

  const [
    inviteRows,
    screeningRows,
    auditRows,
    profInviteRows,
    profSubmissionRows,
    burnoutInviteRows,
    burnoutSubmissionRows,
    specialistInviteRows,
    specialistSubmissionRows,
    attestationInviteRows,
    attestationSubmissionRows,
  ] = await Promise.all([
      prisma.accessInvite.findMany({
        where: {
          testKind: TEST_KIND_SCREENING,
          candidateFolderKey: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: {
          code: true,
          candidateFolderKey: true,
          candidateLastName: true,
          candidateFirstName: true,
          candidateMiddleName: true,
          candidateBirthDate: true,
          candidatePositionLevel: true,
          createdAt: true,
          usedAt: true,
        },
      }),
      prisma.screeningSubmission.findMany({
        where: { kotReport: { not: Prisma.DbNull } },
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          kotReport: true,
          candidateFolderKey: true,
          accessInviteCode: true,
        },
      }),
      prisma.auditSubmission.findMany({
        where: { auditReport: { not: Prisma.DbNull } },
        orderBy: { createdAt: "desc" },
        select: {
          assesseeKey: true,
          firstName: true,
          lastName: true,
          createdAt: true,
          auditReport: true,
          candidateFolderKey: true,
          accessInviteCode: true,
        },
      }),
      prisma.accessInvite.findMany({
        where: {
          testKind: TEST_KIND_PROF_SB_EDUCATION,
          candidateFolderKey: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: {
          code: true,
          candidateFolderKey: true,
          candidateLastName: true,
          candidateFirstName: true,
          candidateMiddleName: true,
          candidateBirthDate: true,
          candidatePositionLevel: true,
          createdAt: true,
          usedAt: true,
        },
      }),
      prisma.profSbEducationSubmission.findMany({
        where: { profReport: { not: Prisma.DbNull } },
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          firstName: true,
          lastName: true,
          candidateFolderKey: true,
          accessInviteCode: true,
          profReport: true,
        },
      }),
      prisma.accessInvite.findMany({
        where: {
          testKind: TEST_KIND_BURNOUT,
          candidateFolderKey: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: {
          code: true,
          candidateFolderKey: true,
          candidateLastName: true,
          candidateFirstName: true,
          candidateMiddleName: true,
          candidateBirthDate: true,
          candidatePositionLevel: true,
          createdAt: true,
          usedAt: true,
        },
      }),
      prisma.burnoutSubmission.findMany({
        where: { burnoutReport: { not: Prisma.DbNull } },
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          firstName: true,
          lastName: true,
          candidateFolderKey: true,
          accessInviteCode: true,
          burnoutReport: true,
        },
      }),
      prisma.accessInvite.findMany({
        where: {
          testKind: TEST_KIND_SPECIALIST_SCREENING,
          candidateFolderKey: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: {
          code: true,
          candidateFolderKey: true,
          candidateLastName: true,
          candidateFirstName: true,
          candidateMiddleName: true,
          candidateBirthDate: true,
          candidatePositionLevel: true,
          createdAt: true,
          usedAt: true,
        },
      }),
      prisma.specialistScreeningSubmission.findMany({
        where: { specialistScreeningReport: { not: Prisma.DbNull } },
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          firstName: true,
          lastName: true,
          candidateFolderKey: true,
          accessInviteCode: true,
          specialistScreeningReport: true,
        },
      }),
      prisma.accessInvite.findMany({
        where: {
          testKind: TEST_KIND_ATTESTATION,
          candidateFolderKey: { not: null },
        },
        orderBy: { createdAt: "desc" },
        select: {
          code: true,
          candidateFolderKey: true,
          candidateLastName: true,
          candidateFirstName: true,
          candidateMiddleName: true,
          candidateBirthDate: true,
          candidatePositionLevel: true,
          createdAt: true,
          usedAt: true,
        },
      }),
      prisma.attestationSubmission.findMany({
        where: { attestationReport: { not: Prisma.DbNull } },
        orderBy: { createdAt: "desc" },
        select: {
          createdAt: true,
          firstName: true,
          lastName: true,
          candidateFolderKey: true,
          accessInviteCode: true,
          attestationReport: true,
        },
      }),
    ]);

  const map = new Map<string, FolderAccumulator>();

  for (const row of inviteRows) {
    const key = row.candidateFolderKey;
    if (!key || !row.candidateLastName || !row.candidateFirstName) {
      continue;
    }
    const displayName = buildCandidateDisplayName({
      lastName: row.candidateLastName,
      firstName: row.candidateFirstName,
      middleName: row.candidateMiddleName,
      birthDate: row.candidateBirthDate,
    });
    // Несоздаём папку только из неиспользованного приглашения — в результатах
    // папка появляется после первого завершённого тестирования.
    if (row.usedAt === null) {
      if (map.has(key)) {
        _upsertFolder(map, key, displayName, {
          pendingInvite: true,
          positionLevel: row.candidatePositionLevel,
          birthDate: row.candidateBirthDate,
          lastName: row.candidateLastName,
          firstName: row.candidateFirstName,
          middleName: row.candidateMiddleName,
          inviteCode: row.code,
        });
      }
      continue;
    }
    _upsertFolder(map, key, displayName, {
      pendingInvite: false,
      lastActivityAt: row.usedAt,
      positionLevel: row.candidatePositionLevel,
      birthDate: row.candidateBirthDate,
      lastName: row.candidateLastName,
      firstName: row.candidateFirstName,
      middleName: row.candidateMiddleName,
      inviteCode: row.code,
    });
  }

  for (const row of screeningRows) {
    if (!row.candidateFolderKey) {
      continue;
    }
    _upsertFolder(map, row.candidateFolderKey, row.candidateFolderKey, {
      hasScreening: true,
      screeningSessions: 1,
      lastActivityAt: row.createdAt,
      hasShortReport: row.kotReport !== null,
      hasFullReport: row.kotReport !== null,
      pendingInvite: false,
      inviteCode: row.accessInviteCode,
    });
  }

  for (const row of auditRows) {
    const hasReport = row.auditReport !== null;
    const linkedDisplayName = `${row.lastName} ${row.firstName}`.trim();

    // Одна папка на человека: если есть candidateFolderKey — только туда.
    // Отдельный ключ audit: оставляем лишь для настоящих legacy-сирот.
    if (row.candidateFolderKey) {
      _upsertFolder(map, row.candidateFolderKey, linkedDisplayName || row.candidateFolderKey, {
        hasAudit: true,
        auditSessions: 1,
        lastActivityAt: row.createdAt,
        hasShortReport: hasReport,
        hasFullReport: hasReport,
        pendingInvite: false,
        lastName: row.lastName,
        firstName: row.firstName,
      });
      continue;
    }

    const key = `audit:${row.assesseeKey}`;
    _upsertFolder(map, key, linkedDisplayName, {
      hasAudit: true,
      auditSessions: 1,
      lastActivityAt: row.createdAt,
      hasShortReport: hasReport,
      hasFullReport: hasReport,
      lastName: row.lastName,
      firstName: row.firstName,
      inviteCode: row.accessInviteCode,
    });
  }

  _mergeProfSbEducationIntoFolders(map, profInviteRows, profSubmissionRows);
  _mergeBurnoutIntoFolders(map, burnoutInviteRows, burnoutSubmissionRows);
  _mergeSpecialistScreeningIntoFolders(map, specialistInviteRows, specialistSubmissionRows);
  _mergeAttestationIntoFolders(map, attestationInviteRows, attestationSubmissionRows);

  const searchQuery = query?.trim() ?? "";
  const folderKeys = [...map.keys()];
  const [statusMap, archiveMarkSet] = await Promise.all([
    loadCandidateFolderStatusMap(folderKeys),
    loadFolderArchiveMarkSet(folderKeys),
  ]);

  const items = [...map.values()]
    .map((row) => _enrichFolderFromCandidateRecord(row, statusMap.get(row.key)))
    .filter((row) => _matchesTypeFilter(row, typeFilter))
    .filter((row) => matchesCandidateSearch(searchQuery, _folderSearchRecord(row)))
    .filter((row) => _folderHasCompletedTestData(row))
    .filter((row) => {
      if (includeAllStatuses) {
        return true;
      }
      const status =
        statusMap.get(row.key)?.lifecycleStatus ??
        (row.key.startsWith("candidate:") ? CANDIDATE_LIFECYCLE_INTERVIEW : null);
      const isArchiveMarked = archiveMarkSet.has(row.key);
      if (folderVisibleInResults(row.key, status, isArchiveMarked, archiveView)) {
        return true;
      }
      // ПРОФ/burnout/specialist-only папки без ACTIVE всё равно показываем в результатах (не в архиве).
      return (
        _profSbEducationVisibleInResults(row, status, archiveView) ||
        _burnoutVisibleInResults(row, status, archiveView) ||
        _specialistScreeningVisibleInResults(row, status, archiveView) ||
        _attestationVisibleInResults(row, status, archiveView)
      );
    })
    .map((row) => {
      const status =
        statusMap.get(row.key)?.lifecycleStatus ??
        (row.key.startsWith("candidate:") ? CANDIDATE_LIFECYCLE_INTERVIEW : null);
      return _toSummary(row, status, archiveMarkSet.has(row.key));
    })
    .sort((a, b) => {
      const aTime = a.lastActivityAt ? Date.parse(a.lastActivityAt) : 0;
      const bTime = b.lastActivityAt ? Date.parse(b.lastActivityAt) : 0;
      return bTime - aTime;
    });

  return items;
}

function _documentViewKind(
  slotId: (typeof EMPLOYEE_DOCUMENT_SLOTS)[number]["id"],
  available: boolean
): "pdf" | "html" | "none" {
  if (!available) {
    return "none";
  }
  if (slotId === "full_report" || slotId === "manager_report" || slotId === "executive_manager_report") {
    return "pdf";
  }
  if (
    slotId === "short_report" ||
    slotId === "dashboard" ||
    slotId === "violations_report" ||
    slotId === "attestation_report"
  ) {
    return "html";
  }
  return "none";
}

/**
 * Собирает summary одной папки без полного пересчёта списка.
 */
export async function getEmployeeFolderSummaryByKey(
  folderKey: string
): Promise<EmployeeFolderSummary | null> {
  try {
    await reconcileProfSbEducationFolderLinks();
  } catch {
    /* не блокируем карточку */
  }
  try {
    await reconcileOrphanAuditFolderLinks();
  } catch {
    /* не блокируем карточку */
  }

  const parsed = parseEmployeeFolderKey(folderKey);
  if (parsed === null) {
    return null;
  }

  const map = new Map<string, FolderAccumulator>();

  if (parsed.kind === "candidate") {
    const [
      inviteRows,
      screeningRows,
      auditRows,
      profInviteRows,
      profSubmissionRows,
      burnoutInviteRows,
      burnoutSubmissionRows,
      specialistInviteRows,
      specialistSubmissionRows,
      attestationInviteRows,
      attestationSubmissionRows,
    ] = await Promise.all([
        prisma.accessInvite.findMany({
          where: {
            testKind: TEST_KIND_SCREENING,
            candidateFolderKey: folderKey,
          },
          orderBy: { createdAt: "desc" },
          select: {
            code: true,
            candidateFolderKey: true,
            candidateLastName: true,
            candidateFirstName: true,
            candidateMiddleName: true,
            candidateBirthDate: true,
            candidatePositionLevel: true,
            createdAt: true,
            usedAt: true,
          },
        }),
        prisma.screeningSubmission.findMany({
          where: { candidateFolderKey: folderKey },
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            kotReport: true,
            candidateFolderKey: true,
            accessInviteCode: true,
          },
        }),
        prisma.auditSubmission.findMany({
          where: { candidateFolderKey: folderKey },
          orderBy: { createdAt: "desc" },
          select: {
            firstName: true,
            lastName: true,
            createdAt: true,
            auditReport: true,
            candidateFolderKey: true,
          },
        }),
        prisma.accessInvite.findMany({
          where: {
            testKind: TEST_KIND_PROF_SB_EDUCATION,
            candidateFolderKey: folderKey,
          },
          orderBy: { createdAt: "desc" },
          select: {
            code: true,
            candidateFolderKey: true,
            candidateLastName: true,
            candidateFirstName: true,
            candidateMiddleName: true,
            candidateBirthDate: true,
            candidatePositionLevel: true,
            createdAt: true,
            usedAt: true,
          },
        }),
        prisma.profSbEducationSubmission.findMany({
          where: { candidateFolderKey: folderKey },
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            firstName: true,
            lastName: true,
            candidateFolderKey: true,
            accessInviteCode: true,
            profReport: true,
          },
        }),
        prisma.accessInvite.findMany({
          where: {
            testKind: TEST_KIND_BURNOUT,
            candidateFolderKey: folderKey,
          },
          orderBy: { createdAt: "desc" },
          select: {
            code: true,
            candidateFolderKey: true,
            candidateLastName: true,
            candidateFirstName: true,
            candidateMiddleName: true,
            candidateBirthDate: true,
            candidatePositionLevel: true,
            createdAt: true,
            usedAt: true,
          },
        }),
        prisma.burnoutSubmission.findMany({
          where: { candidateFolderKey: folderKey },
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            firstName: true,
            lastName: true,
            candidateFolderKey: true,
            accessInviteCode: true,
            burnoutReport: true,
          },
        }),
        prisma.accessInvite.findMany({
          where: {
            testKind: TEST_KIND_SPECIALIST_SCREENING,
            candidateFolderKey: folderKey,
          },
          orderBy: { createdAt: "desc" },
          select: {
            code: true,
            candidateFolderKey: true,
            candidateLastName: true,
            candidateFirstName: true,
            candidateMiddleName: true,
            candidateBirthDate: true,
            candidatePositionLevel: true,
            createdAt: true,
            usedAt: true,
          },
        }),
        prisma.specialistScreeningSubmission.findMany({
          where: { candidateFolderKey: folderKey },
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            firstName: true,
            lastName: true,
            candidateFolderKey: true,
            accessInviteCode: true,
            specialistScreeningReport: true,
          },
        }),
        prisma.accessInvite.findMany({
          where: {
            testKind: TEST_KIND_ATTESTATION,
            candidateFolderKey: folderKey,
          },
          orderBy: { createdAt: "desc" },
          select: {
            code: true,
            candidateFolderKey: true,
            candidateLastName: true,
            candidateFirstName: true,
            candidateMiddleName: true,
            candidateBirthDate: true,
            candidatePositionLevel: true,
            createdAt: true,
            usedAt: true,
          },
        }),
        prisma.attestationSubmission.findMany({
          where: { candidateFolderKey: folderKey },
          orderBy: { createdAt: "desc" },
          select: {
            createdAt: true,
            firstName: true,
            lastName: true,
            candidateFolderKey: true,
            accessInviteCode: true,
            attestationReport: true,
          },
        }),
      ]);

    for (const row of inviteRows) {
      if (!row.candidateLastName || !row.candidateFirstName) {
        continue;
      }
      const displayName = buildCandidateDisplayName({
        lastName: row.candidateLastName,
        firstName: row.candidateFirstName,
        middleName: row.candidateMiddleName,
        birthDate: row.candidateBirthDate,
      });
      if (row.usedAt === null) {
        if (map.has(folderKey)) {
          _upsertFolder(map, folderKey, displayName, {
            pendingInvite: true,
            positionLevel: row.candidatePositionLevel,
            birthDate: row.candidateBirthDate,
            lastName: row.candidateLastName,
            firstName: row.candidateFirstName,
            middleName: row.candidateMiddleName,
            inviteCode: row.code,
          });
        }
        continue;
      }
      _upsertFolder(map, folderKey, displayName, {
        pendingInvite: false,
        lastActivityAt: row.usedAt,
        positionLevel: row.candidatePositionLevel,
        birthDate: row.candidateBirthDate,
        lastName: row.candidateLastName,
        firstName: row.candidateFirstName,
        middleName: row.candidateMiddleName,
        inviteCode: row.code,
      });
    }

    for (const row of screeningRows) {
      _upsertFolder(map, folderKey, folderKey, {
        hasScreening: true,
        screeningSessions: 1,
        lastActivityAt: row.createdAt,
        hasShortReport: row.kotReport !== null,
        hasFullReport: row.kotReport !== null,
        pendingInvite: false,
        inviteCode: row.accessInviteCode,
      });
    }

    for (const row of auditRows) {
      const hasReport = row.auditReport !== null;
      const linkedDisplayName = `${row.lastName} ${row.firstName}`.trim();
      _upsertFolder(map, folderKey, linkedDisplayName || folderKey, {
        hasAudit: true,
        auditSessions: 1,
        lastActivityAt: row.createdAt,
        hasShortReport: hasReport,
        hasFullReport: hasReport,
        pendingInvite: false,
        lastName: row.lastName,
        firstName: row.firstName,
      });
    }

    _mergeProfSbEducationIntoFolders(map, profInviteRows, profSubmissionRows);
    _mergeBurnoutIntoFolders(map, burnoutInviteRows, burnoutSubmissionRows);
    _mergeSpecialistScreeningIntoFolders(map, specialistInviteRows, specialistSubmissionRows);
    _mergeAttestationIntoFolders(map, attestationInviteRows, attestationSubmissionRows);
  } else {
    const auditRows = await prisma.auditSubmission.findMany({
      where: { assesseeKey: parsed.assesseeKey },
      orderBy: { createdAt: "desc" },
      select: {
        assesseeKey: true,
        firstName: true,
        lastName: true,
        createdAt: true,
        auditReport: true,
      },
    });

    for (const row of auditRows) {
      const hasReport = row.auditReport !== null;
      const displayName = `${row.lastName} ${row.firstName}`.trim();
      _upsertFolder(map, folderKey, displayName, {
        hasAudit: true,
        auditSessions: 1,
        lastActivityAt: row.createdAt,
        hasShortReport: hasReport,
        hasFullReport: hasReport,
        lastName: row.lastName,
        firstName: row.firstName,
      });
    }
  }

  const acc = map.get(folderKey);
  if (acc === undefined) {
    return null;
  }

  const [statusMap, archiveMarkSet] = await Promise.all([
    loadCandidateFolderStatusMap([folderKey]),
    loadFolderArchiveMarkSet([folderKey]),
  ]);
  const enriched = _enrichFolderFromCandidateRecord(acc, statusMap.get(folderKey));
  const status =
    statusMap.get(folderKey)?.lifecycleStatus ??
    (folderKey.startsWith("candidate:") ? CANDIDATE_LIFECYCLE_INTERVIEW : null);
  const summary = _toSummary(enriched, status, archiveMarkSet.has(folderKey));
  const positionProfileLabel = await _loadPositionProfileLabelForFolder(folderKey);
  return { ...summary, positionProfileLabel };
}

async function _loadPositionProfileLabelForFolder(folderKey: string): Promise<string | null> {
  const row = await prisma.accessInvite.findFirst({
    where: { candidateFolderKey: folderKey, positionProfileId: { not: null } },
    orderBy: { createdAt: "desc" },
    select: {
      positionProfile: { select: { title: true } },
      positionProfileVersion: { select: { version: true } },
    },
  });
  if (!row?.positionProfile || !row.positionProfileVersion) {
    return null;
  }
  return `${row.positionProfile.title} (v${String(row.positionProfileVersion.version)})`;
}

/**
 * Возвращает детальную карточку папки сотрудника.
 */
export async function getEmployeeFolderDetail(
  folderKey: string
): Promise<EmployeeFolderDetail | null> {
  const summary = await getEmployeeFolderSummaryByKey(folderKey);
  if (!summary) {
    return null;
  }

  const hasScreeningAndInterview = summary.hasScreening && summary.hasInterview;
  const reportSessions = await listFolderReportSessions(folderKey);
  const burnoutSessions =
    summary.key.startsWith("candidate:")
      ? await listFolderBurnoutSessions(folderKey)
      : [];
  const specialistScreeningSessions =
    summary.key.startsWith("candidate:")
      ? await listFolderSpecialistScreeningSessions(folderKey)
      : [];
  const attestationSessions =
    summary.key.startsWith("candidate:") ? await listFolderAttestationSessions(folderKey) : [];
  const profSbEducationSessions =
    summary.key.startsWith("candidate:")
      ? await listFolderProfSbEducationSessions(folderKey)
      : [];
  const hasScreeningReport = reportSessions.some((item) => item.source === "screening");
  const hasAuditReport = reportSessions.some((item) => item.source === "audit");
  const hasProctorReport = await folderHasProctorReport(folderKey);

  const documents = EMPLOYEE_DOCUMENT_SLOTS.map((slot) => {
    let available = false;

    switch (slot.id) {
      case "resume":
        available = hasScreeningAndInterview;
        break;
      case "short_report":
        available = hasScreeningReport || hasAuditReport;
        break;
      case "full_report":
        available = hasScreeningReport || hasAuditReport;
        break;
      case "manager_report":
        available = hasAuditReport;
        break;
      case "executive_manager_report":
        available = hasScreeningReport || hasAuditReport;
        break;
      case "violations_report":
        available = hasProctorReport;
        break;
      case "commission_reports":
        available = hasScreeningAndInterview;
        break;
      case "dashboard":
        available = hasAuditReport;
        break;
      case "attestation_report":
        available = attestationSessions.length > 0;
        break;
      case "attestation_brief_report":
        available = attestationSessions.some((session) => session.hasBriefReport);
        break;
    }

    return {
      id: slot.id,
      title: slot.title,
      description: slot.description,
      available,
      viewKind: _documentViewKind(slot.id, available),
    };
  }).filter((slot) => slot.available);

  const dataItems = await loadEmployeeFolderDataItems(folderKey);
  const uploadedFiles = await listEmployeeFolderFiles(folderKey);
  const storedAuditReport = await loadLatestAuditReportJsonForFolder(folderKey);
  const dashboardSource = await loadLatestAuditDashboardSource(folderKey);
  const dashboardPreview = buildEmployeeDashboardPreview(
    parseStoredAuditReportJson(storedAuditReport)
  );
  const dashboardVisual = buildEmployeeDashboardVisual(dashboardSource);
  const markedCompleteWithoutReport = await _listMarkedCompleteWithoutReport(folderKey, {
    hasSpecialistScreening: specialistScreeningSessions.length > 0,
    hasBurnout: burnoutSessions.length > 0,
    hasAttestation: attestationSessions.length > 0,
    hasProfSbEducation: profSbEducationSessions.length > 0,
  });

  return {
    ...summary,
    documents,
    dataItems,
    reportSessions,
    burnoutSessions,
    specialistScreeningSessions,
    attestationSessions,
    profSbEducationSessions,
    markedCompleteWithoutReport,
    uploadedFiles,
    dashboardPreview,
    dashboardVisual,
  };
}

async function _listMarkedCompleteWithoutReport(
  folderKey: string,
  folderHasReport: {
    hasSpecialistScreening: boolean;
    hasBurnout: boolean;
    hasAttestation: boolean;
    hasProfSbEducation: boolean;
  }
): Promise<EmployeeFolderDetail["markedCompleteWithoutReport"]> {
  const invites = await prisma.accessInvite.findMany({
    where: {
      candidateFolderKey: folderKey,
      usedAt: { not: null },
      testKind: {
        in: [
          TEST_KIND_SPECIALIST_SCREENING,
          TEST_KIND_BURNOUT,
          TEST_KIND_ATTESTATION,
          TEST_KIND_PROF_SB_EDUCATION,
        ],
      },
    },
    select: {
      code: true,
      testKind: true,
      usedAt: true,
    },
    orderBy: { usedAt: "desc" },
  });

  const out: Array<EmployeeFolderDetail["markedCompleteWithoutReport"][number]> = [];
  for (const invite of invites) {
    if (!isTestKind(invite.testKind) || invite.usedAt === null) {
      continue;
    }
    // Старый «пройденный» код без ответов не пугаем, если в папке уже есть отчёт
    // по другому коду того же теста (частый кейс после повторного приглашения).
    if (
      (invite.testKind === TEST_KIND_SPECIALIST_SCREENING &&
        folderHasReport.hasSpecialistScreening) ||
      (invite.testKind === TEST_KIND_BURNOUT && folderHasReport.hasBurnout) ||
      (invite.testKind === TEST_KIND_ATTESTATION && folderHasReport.hasAttestation) ||
      (invite.testKind === TEST_KIND_PROF_SB_EDUCATION && folderHasReport.hasProfSbEducation)
    ) {
      continue;
    }
    const hasSession = await _inviteHasStoredAnswers(invite.code, invite.testKind);
    if (hasSession) {
      continue;
    }
    out.push({
      testKind: invite.testKind,
      testKindLabel: TEST_KIND_LABELS[invite.testKind],
      accessCode: invite.code,
      usedAt: formatMoscowDateTime(invite.usedAt),
    });
  }
  return out;
}

async function _inviteHasStoredAnswers(code: string, testKind: string): Promise<boolean> {
  if (testKind === TEST_KIND_SPECIALIST_SCREENING) {
    const row = await prisma.specialistScreeningSubmission.findFirst({
      where: { accessInviteCode: code },
      select: { answers: true },
    });
    if (_jsonObjectHasKeys(row?.answers)) {
      return true;
    }
    return _hasOrphanAnswersForInviteCode(code, "specialist_screening");
  }
  if (testKind === TEST_KIND_BURNOUT) {
    const row = await prisma.burnoutSubmission.findFirst({
      where: { accessInviteCode: code },
      select: { answers: true },
    });
    if (_jsonObjectHasKeys(row?.answers)) {
      return true;
    }
    return _hasOrphanAnswersForInviteCode(code, "burnout");
  }
  if (testKind === TEST_KIND_ATTESTATION) {
    const row = await prisma.attestationSubmission.findFirst({
      where: { accessInviteCode: code },
      select: { answers: true },
    });
    if (_jsonObjectHasKeys(row?.answers)) {
      return true;
    }
    return _hasOrphanAnswersForInviteCode(code, "attestation");
  }
  if (testKind === TEST_KIND_PROF_SB_EDUCATION) {
    const row = await prisma.profSbEducationSubmission.findFirst({
      where: { accessInviteCode: code },
      select: { answers: true },
    });
    if (_jsonObjectHasKeys(row?.answers)) {
      return true;
    }
    return _hasOrphanAnswersForInviteCode(code, "prof_sb_education");
  }
  return false;
}

/**
 * Проверяет ответы без accessInviteCode по ФИО из приглашения (legacy sync).
 */
async function _hasOrphanAnswersForInviteCode(
  code: string,
  kind: "specialist_screening" | "burnout" | "attestation" | "prof_sb_education"
): Promise<boolean> {
  const invite = await prisma.accessInvite.findFirst({
    where: { code },
    select: { candidateFirstName: true, candidateLastName: true },
  });
  const firstName = invite?.candidateFirstName?.trim() ?? "";
  const lastName = invite?.candidateLastName?.trim() ?? "";
  if (firstName.length === 0 || lastName.length === 0) {
    return false;
  }
  const where = {
    accessInviteCode: null,
    firstName: { equals: firstName, mode: "insensitive" as const },
    lastName: { equals: lastName, mode: "insensitive" as const },
  };
  if (kind === "specialist_screening") {
    const row = await prisma.specialistScreeningSubmission.findFirst({
      where,
      select: { answers: true },
    });
    return _jsonObjectHasKeys(row?.answers);
  }
  if (kind === "burnout") {
    const row = await prisma.burnoutSubmission.findFirst({
      where,
      select: { answers: true },
    });
    return _jsonObjectHasKeys(row?.answers);
  }
  if (kind === "attestation") {
    const row = await prisma.attestationSubmission.findFirst({
      where,
      select: { answers: true },
    });
    return _jsonObjectHasKeys(row?.answers);
  }
  const row = await prisma.profSbEducationSubmission.findFirst({
    where,
    select: { answers: true },
  });
  return _jsonObjectHasKeys(row?.answers);
}

function _jsonObjectHasKeys(value: unknown): boolean {
  return typeof value === "object" && value !== null && Object.keys(value).length > 0;
}

type ProfSbEducationInviteRow = {
  code: string;
  candidateFolderKey: string | null;
  candidateLastName: string | null;
  candidateFirstName: string | null;
  candidateMiddleName: string | null;
  candidateBirthDate: Date | null;
  candidatePositionLevel: string | null;
  createdAt: Date;
  usedAt: Date | null;
};

type ProfSbEducationSubmissionRow = {
  createdAt: Date;
  firstName: string;
  lastName: string;
  candidateFolderKey: string | null;
  accessInviteCode: string | null;
  profReport: unknown;
};

/**
 * Добавляет в индекс папок приглашения и прохождения ПРОФ СБ + ПРОФ образование.
 */
function _mergeProfSbEducationIntoFolders(
  map: Map<string, FolderAccumulator>,
  inviteRows: ReadonlyArray<ProfSbEducationInviteRow>,
  submissionRows: ReadonlyArray<ProfSbEducationSubmissionRow>
): void {
  for (const row of inviteRows) {
    const key = row.candidateFolderKey;
    if (!key || !row.candidateLastName || !row.candidateFirstName) {
      continue;
    }
    const displayName = buildCandidateDisplayName({
      lastName: row.candidateLastName,
      firstName: row.candidateFirstName,
      middleName: row.candidateMiddleName,
      birthDate: row.candidateBirthDate,
    });
    if (row.usedAt === null) {
      if (map.has(key)) {
        _upsertFolder(map, key, displayName, {
          pendingInvite: true,
          positionLevel: row.candidatePositionLevel,
          birthDate: row.candidateBirthDate,
          lastName: row.candidateLastName,
          firstName: row.candidateFirstName,
          middleName: row.candidateMiddleName,
          inviteCode: row.code,
        });
      }
      continue;
    }
    if (map.has(key)) {
      _upsertFolder(map, key, displayName, {
        pendingInvite: false,
        positionLevel: row.candidatePositionLevel,
        birthDate: row.candidateBirthDate,
        lastName: row.candidateLastName,
        firstName: row.candidateFirstName,
        middleName: row.candidateMiddleName,
        inviteCode: row.code,
      });
    }
  }

  for (const row of submissionRows) {
    if (!row.candidateFolderKey) {
      continue;
    }
    const displayName = `${row.lastName} ${row.firstName}`.trim();
    _upsertFolder(map, row.candidateFolderKey, displayName || row.candidateFolderKey, {
      hasProfSbEducation: true,
      profSbEducationSessionCount: 1,
      lastActivityAt: row.createdAt,
      pendingInvite: false,
      lastName: row.lastName,
      firstName: row.firstName,
      inviteCode: row.accessInviteCode,
      hasShortReport: row.profReport !== null,
      hasFullReport: row.profReport !== null,
    });
  }
}

/**
 * ПРОФ-only папки показываем в «Результатах», даже если lifecycle ещё не ACTIVE.
 */
function _profSbEducationVisibleInResults(
  row: FolderAccumulator,
  lifecycleStatus: CandidateLifecycleStatus | null,
  archiveView: boolean
): boolean {
  if (!row.hasProfSbEducation || !row.key.startsWith("candidate:")) {
    return false;
  }
  if (row.profSbEducationSessionCount <= 0) {
    return false;
  }
  if (archiveView) {
    return lifecycleStatus === CANDIDATE_LIFECYCLE_ARCHIVED;
  }
  return lifecycleStatus !== CANDIDATE_LIFECYCLE_ARCHIVED;
}

/**
 * В результатах показываем папку только после хотя бы одного завершённого теста.
 */
function _folderHasCompletedTestData(row: FolderAccumulator): boolean {
  return (
    row.screeningSessions > 0 ||
    row.auditSessions > 0 ||
    row.profSbEducationSessionCount > 0 ||
    row.burnoutSessionCount > 0 ||
    row.specialistScreeningSessionCount > 0 ||
    row.attestationSessionCount > 0 ||
    row.hasScreening ||
    row.hasAudit ||
    row.hasBurnout ||
    row.hasSpecialistScreening ||
    row.hasAttestation
  );
}

type BurnoutInviteRow = {
  code: string;
  candidateFolderKey: string | null;
  candidateLastName: string | null;
  candidateFirstName: string | null;
  candidateMiddleName: string | null;
  candidateBirthDate: Date | null;
  candidatePositionLevel: string | null;
  createdAt: Date;
  usedAt: Date | null;
};

type BurnoutSubmissionRow = {
  createdAt: Date;
  firstName: string;
  lastName: string;
  candidateFolderKey: string | null;
  accessInviteCode: string | null;
  burnoutReport: unknown;
};

/**
 * Добавляет в индекс папок приглашения и прохождения теста на выгорание.
 */
function _mergeBurnoutIntoFolders(
  map: Map<string, FolderAccumulator>,
  inviteRows: ReadonlyArray<BurnoutInviteRow>,
  submissionRows: ReadonlyArray<BurnoutSubmissionRow>
): void {
  for (const row of inviteRows) {
    const key = row.candidateFolderKey;
    if (!key || !row.candidateLastName || !row.candidateFirstName) {
      continue;
    }
    const displayName = buildCandidateDisplayName({
      lastName: row.candidateLastName,
      firstName: row.candidateFirstName,
      middleName: row.candidateMiddleName,
      birthDate: row.candidateBirthDate,
    });
    if (row.usedAt === null) {
      if (map.has(key)) {
        _upsertFolder(map, key, displayName, {
          pendingInvite: true,
          positionLevel: row.candidatePositionLevel,
          birthDate: row.candidateBirthDate,
          lastName: row.candidateLastName,
          firstName: row.candidateFirstName,
          middleName: row.candidateMiddleName,
          inviteCode: row.code,
        });
      }
      continue;
    }
    if (map.has(key)) {
      _upsertFolder(map, key, displayName, {
        pendingInvite: false,
        positionLevel: row.candidatePositionLevel,
        birthDate: row.candidateBirthDate,
        lastName: row.candidateLastName,
        firstName: row.candidateFirstName,
        middleName: row.candidateMiddleName,
        inviteCode: row.code,
      });
    }
  }

  for (const row of submissionRows) {
    if (!row.candidateFolderKey) {
      continue;
    }
    const displayName = `${row.lastName} ${row.firstName}`.trim();
    _upsertFolder(map, row.candidateFolderKey, displayName || row.candidateFolderKey, {
      hasBurnout: true,
      burnoutSessionCount: 1,
      lastActivityAt: row.createdAt,
      pendingInvite: false,
      lastName: row.lastName,
      firstName: row.firstName,
      inviteCode: row.accessInviteCode,
      hasShortReport: row.burnoutReport !== null,
      hasFullReport: row.burnoutReport !== null,
    });
  }
}

/**
 * Burnout-only папки показываем в «Результатах», даже если lifecycle ещё не ACTIVE.
 */
function _burnoutVisibleInResults(
  row: FolderAccumulator,
  lifecycleStatus: CandidateLifecycleStatus | null,
  archiveView: boolean
): boolean {
  if (!row.key.startsWith("candidate:") || row.burnoutSessionCount <= 0) {
    return false;
  }
  if (archiveView) {
    return lifecycleStatus === CANDIDATE_LIFECYCLE_ARCHIVED;
  }
  return lifecycleStatus !== CANDIDATE_LIFECYCLE_ARCHIVED;
}

type SpecialistScreeningInviteRow = {
  code: string;
  candidateFolderKey: string | null;
  candidateLastName: string | null;
  candidateFirstName: string | null;
  candidateMiddleName: string | null;
  candidateBirthDate: Date | null;
  candidatePositionLevel: string | null;
  createdAt: Date;
  usedAt: Date | null;
};

type SpecialistScreeningSubmissionRow = {
  createdAt: Date;
  firstName: string;
  lastName: string;
  candidateFolderKey: string | null;
  accessInviteCode: string | null;
  specialistScreeningReport: unknown;
};

/**
 * Добавляет в индекс папок приглашения и прохождения скрининга направления к специалисту.
 */
function _mergeSpecialistScreeningIntoFolders(
  map: Map<string, FolderAccumulator>,
  inviteRows: ReadonlyArray<SpecialistScreeningInviteRow>,
  submissionRows: ReadonlyArray<SpecialistScreeningSubmissionRow>
): void {
  const folderByInviteCode = new Map<string, string>();
  for (const row of inviteRows) {
    const key = row.candidateFolderKey;
    if (!key || !row.candidateLastName || !row.candidateFirstName) {
      continue;
    }
    folderByInviteCode.set(row.code, key);
    const displayName = buildCandidateDisplayName({
      lastName: row.candidateLastName,
      firstName: row.candidateFirstName,
      middleName: row.candidateMiddleName,
      birthDate: row.candidateBirthDate,
    });
    // usedAt без submission не ставим hasSpecialistScreening — иначе чип в списке
    // есть, а в папке отчёта нет (после ручного «Завершить прохождение»).
    if (row.usedAt === null) {
      if (map.has(key)) {
        _upsertFolder(map, key, displayName, {
          pendingInvite: true,
          positionLevel: row.candidatePositionLevel,
          birthDate: row.candidateBirthDate,
          lastName: row.candidateLastName,
          firstName: row.candidateFirstName,
          middleName: row.candidateMiddleName,
          inviteCode: row.code,
        });
      }
      continue;
    }
    if (map.has(key)) {
      _upsertFolder(map, key, displayName, {
        pendingInvite: false,
        positionLevel: row.candidatePositionLevel,
        birthDate: row.candidateBirthDate,
        lastName: row.candidateLastName,
        firstName: row.candidateFirstName,
        middleName: row.candidateMiddleName,
        inviteCode: row.code,
      });
    }
  }

  for (const row of submissionRows) {
    const folderKey =
      row.candidateFolderKey ??
      (row.accessInviteCode ? folderByInviteCode.get(row.accessInviteCode) ?? null : null);
    if (!folderKey) {
      continue;
    }
    const displayName = `${row.lastName} ${row.firstName}`.trim();
    _upsertFolder(map, folderKey, displayName || folderKey, {
      hasSpecialistScreening: true,
      specialistScreeningSessionCount: 1,
      lastActivityAt: row.createdAt,
      pendingInvite: false,
      lastName: row.lastName,
      firstName: row.firstName,
      inviteCode: row.accessInviteCode,
      hasShortReport: row.specialistScreeningReport !== null,
      hasFullReport: row.specialistScreeningReport !== null,
    });
  }
}

/**
 * Specialist-screening-only папки показываем в «Результатах», даже если lifecycle ещё не ACTIVE.
 */
function _specialistScreeningVisibleInResults(
  row: FolderAccumulator,
  lifecycleStatus: CandidateLifecycleStatus | null,
  archiveView: boolean
): boolean {
  if (!row.key.startsWith("candidate:") || row.specialistScreeningSessionCount <= 0) {
    return false;
  }
  if (archiveView) {
    return lifecycleStatus === CANDIDATE_LIFECYCLE_ARCHIVED;
  }
  return lifecycleStatus !== CANDIDATE_LIFECYCLE_ARCHIVED;
}

type AttestationInviteRow = {
  code: string;
  candidateFolderKey: string | null;
  candidateLastName: string | null;
  candidateFirstName: string | null;
  candidateMiddleName: string | null;
  candidateBirthDate: Date | null;
  candidatePositionLevel: string | null;
  createdAt: Date;
  usedAt: Date | null;
};

type AttestationSubmissionRow = {
  createdAt: Date;
  firstName: string;
  lastName: string;
  candidateFolderKey: string | null;
  accessInviteCode: string | null;
  attestationReport: unknown;
};

/**
 * Добавляет в индекс папок приглашения и прохождения аттестации.
 */
function _mergeAttestationIntoFolders(
  map: Map<string, FolderAccumulator>,
  inviteRows: ReadonlyArray<AttestationInviteRow>,
  submissionRows: ReadonlyArray<AttestationSubmissionRow>
): void {
  for (const row of inviteRows) {
    const key = row.candidateFolderKey;
    if (!key || !row.candidateLastName || !row.candidateFirstName) {
      continue;
    }
    const displayName = buildCandidateDisplayName({
      lastName: row.candidateLastName,
      firstName: row.candidateFirstName,
      middleName: row.candidateMiddleName,
      birthDate: row.candidateBirthDate,
    });
    if (row.usedAt === null) {
      if (map.has(key)) {
        _upsertFolder(map, key, displayName, {
          pendingInvite: true,
          positionLevel: row.candidatePositionLevel,
          birthDate: row.candidateBirthDate,
          lastName: row.candidateLastName,
          firstName: row.candidateFirstName,
          middleName: row.candidateMiddleName,
          inviteCode: row.code,
        });
      }
      continue;
    }
    if (map.has(key)) {
      _upsertFolder(map, key, displayName, {
        pendingInvite: false,
        positionLevel: row.candidatePositionLevel,
        birthDate: row.candidateBirthDate,
        lastName: row.candidateLastName,
        firstName: row.candidateFirstName,
        middleName: row.candidateMiddleName,
        inviteCode: row.code,
      });
    }
  }

  for (const row of submissionRows) {
    if (!row.candidateFolderKey) {
      continue;
    }
    const displayName = `${row.lastName} ${row.firstName}`.trim();
    _upsertFolder(map, row.candidateFolderKey, displayName || row.candidateFolderKey, {
      hasAttestation: true,
      attestationSessionCount: 1,
      lastActivityAt: row.createdAt,
      pendingInvite: false,
      lastName: row.lastName,
      firstName: row.firstName,
      inviteCode: row.accessInviteCode,
      hasShortReport: row.attestationReport !== null,
      hasFullReport: row.attestationReport !== null,
    });
  }
}

/**
 * Attestation-only папки показываем в «Результатах», даже если lifecycle ещё не ACTIVE.
 */
function _attestationVisibleInResults(
  row: FolderAccumulator,
  lifecycleStatus: CandidateLifecycleStatus | null,
  archiveView: boolean
): boolean {
  if (!row.key.startsWith("candidate:") || row.attestationSessionCount <= 0) {
    return false;
  }
  if (archiveView) {
    return lifecycleStatus === CANDIDATE_LIFECYCLE_ARCHIVED;
  }
  return lifecycleStatus !== CANDIDATE_LIFECYCLE_ARCHIVED;
}
