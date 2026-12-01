import { getAuditStepDevTitle } from "@/lib/audit/auditStepDevTitles";
import { getAuditStepByIndex } from "@/lib/audit/auditSteps";
import type { AuditInternalKey } from "@/lib/audit/auditTypes";
import type { RawAnswersRecord } from "@/lib/admin/fetchRawAnswersRecords";
import {
  REPORT_EXPORT_TEST_KIND_LABELS,
  type ReportExportTestKind,
} from "@/lib/admin/reportExportKinds";
import { formatMoscowDateTime } from "@/lib/datetime/moscowTime";

export const FOLDER_ANSWERS_JSON_SCHEMA_VERSION = 2;

const SCREENING_PART_TITLES: Record<"step1" | "step2" | "step3" | "step4", string> = {
  step1: "КОТ — краткий ориентировочный тест",
  step2: "Мотивация (Герчиков)",
  step3: "Эмоциональный фон (шкала Ликерта)",
  step4: "Анкета кандидата",
};

export type FolderAnswersJsonSession = {
  sessionId: string;
  testKind: ReportExportTestKind;
  testLabel: string;
  completedAt: string;
  lastName: string;
  firstName: string;
  folderKey: string | null;
  answers: unknown;
};

export type FolderAnswersJsonPayload = {
  schemaVersion: typeof FOLDER_ANSWERS_JSON_SCHEMA_VERSION;
  folderKey: string;
  exportedAt: string;
  person: string;
  /** Краткий оглавление: какие тесты и сколько прохождений. */
  summary: ReadonlyArray<{
    testKind: ReportExportTestKind;
    testLabel: string;
    sessionCount: number;
  }>;
  /** Ответы сгруппированы по типу теста — удобно открывать нужный блок. */
  byTest: Record<
    string,
    {
      testKind: ReportExportTestKind;
      testLabel: string;
      sessions: ReadonlyArray<FolderAnswersJsonSession>;
    }
  >;
  /** Хронологический список (от новых к старым); у каждой записи есть testLabel. */
  sessions: ReadonlyArray<FolderAnswersJsonSession>;
};

/**
 * Собирает читаемый JSON-отчёт по сырым записям ответов.
 */
export function buildFolderAnswersJsonPayload(
  folderKey: string,
  person: string,
  records: ReadonlyArray<RawAnswersRecord>
): FolderAnswersJsonPayload {
  const sessions = records.map((record) => _mapSession(record));

  const byTest: FolderAnswersJsonPayload["byTest"] = {};
  for (const session of sessions) {
    const bucket =
      byTest[session.testKind] ??
      (byTest[session.testKind] = {
        testKind: session.testKind,
        testLabel: session.testLabel,
        sessions: [],
      });
    (bucket.sessions as FolderAnswersJsonSession[]).push(session);
  }

  const summary = Object.values(byTest)
    .map((group) => ({
      testKind: group.testKind,
      testLabel: group.testLabel,
      sessionCount: group.sessions.length,
    }))
    .sort((a, b) => a.testLabel.localeCompare(b.testLabel, "ru"));

  return {
    schemaVersion: FOLDER_ANSWERS_JSON_SCHEMA_VERSION,
    folderKey,
    exportedAt: formatMoscowDateTime(new Date()),
    person,
    summary,
    byTest,
    sessions,
  };
}

function _mapSession(record: RawAnswersRecord): FolderAnswersJsonSession {
  return {
    sessionId: record.sessionId,
    testKind: record.testKind,
    testLabel: REPORT_EXPORT_TEST_KIND_LABELS[record.testKind],
    completedAt: record.completedAt,
    lastName: record.lastName,
    firstName: record.firstName,
    folderKey: record.folderKey,
    answers: _annotateAnswers(record),
  };
}

function _annotateAnswers(record: RawAnswersRecord): unknown {
  const raw = record.answers;

  if (record.testKind === "screening") {
    return _annotateScreening(raw);
  }
  if (record.testKind === "audit_middle" || record.testKind === "audit_senior") {
    return _annotateAudit(raw, record.testKind);
  }
  if (record.testKind === "burnout") {
    return _annotateBurnout(raw);
  }
  if (record.testKind === "attestation") {
    return _annotatePlainBlock(raw, "Аттестация — ответы по блокам методик");
  }
  if (record.testKind === "specialist_screening") {
    return _annotatePlainBlock(raw, "PHQ-9, GAD-7, ASRS и др.");
  }
  if (record.testKind === "prof_sb_education") {
    return _annotatePlainBlock(raw, "ПРОФ СБ + ПРОФ образование");
  }
  return raw;
}

function _annotateScreening(raw: Record<string, unknown>): unknown {
  const parts: Array<{ part: string; title: string; data: unknown }> = [];
  for (const key of ["step1", "step2", "step3", "step4"] as const) {
    if (key in raw) {
      parts.push({
        part: key,
        title: SCREENING_PART_TITLES[key],
        data: raw[key],
      });
    }
  }
  return {
    testLabel: REPORT_EXPORT_TEST_KIND_LABELS.screening,
    accessInviteCode: raw.accessInviteCode ?? "",
    parts,
  };
}

function _annotateAudit(
  raw: Record<string, unknown>,
  testKind: "audit_middle" | "audit_senior"
): unknown {
  const steps =
    raw.steps && typeof raw.steps === "object" && raw.steps !== null
      ? (raw.steps as Record<string, unknown>)
      : {};

  const methodologySteps = Object.entries(steps)
    .map(([stepKey, data]) => {
      const stepIndex = Number.parseInt(stepKey, 10);
      const config = Number.isFinite(stepIndex) ? getAuditStepByIndex(stepIndex) : null;
      const internalKey = config?.internalKey;
      const methodologyTitle =
        internalKey != null
          ? getAuditStepDevTitle(internalKey as AuditInternalKey)
          : `Шаг ${stepKey}`;

      return {
        stepIndex: Number.isFinite(stepIndex) ? stepIndex : stepKey,
        slug: config?.slug ?? null,
        methodologyTitle,
        internalKey: internalKey ?? null,
        responses: data,
      };
    })
    .sort((a, b) => {
      const ai = typeof a.stepIndex === "number" ? a.stepIndex : 999;
      const bi = typeof b.stepIndex === "number" ? b.stepIndex : 999;
      return ai - bi;
    });

  return {
    testLabel: REPORT_EXPORT_TEST_KIND_LABELS[testKind],
    assesseeKey: raw.assesseeKey ?? "",
    methodologySteps,
  };
}

function _annotateBurnout(raw: Record<string, unknown>): unknown {
  return {
    testLabel: REPORT_EXPORT_TEST_KIND_LABELS.burnout,
    assesseeKey: raw.assesseeKey ?? "",
    accessInviteCode: raw.accessInviteCode ?? "",
    methodologyTitle: "Опросник Маслач (Maslach)",
    responses: raw.maslach ?? raw,
  };
}

function _annotatePlainBlock(raw: Record<string, unknown>, methodologyTitle: string): unknown {
  const { assesseeKey, accessInviteCode, jobTitle, ...rest } = raw;
  const keys = Object.keys(rest);
  return {
    assesseeKey: assesseeKey ?? "",
    accessInviteCode: accessInviteCode ?? "",
    ...(jobTitle !== undefined ? { jobTitle } : {}),
    methodologyTitle,
    responses: keys.length > 0 ? rest : raw,
  };
}