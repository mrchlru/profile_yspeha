import type { CandidateLifecycleStatus } from "@/lib/admin/candidateFolderTypes";
import type { EmployeeDashboardVisual } from "@/lib/admin/employeeDashboardTypes";

export type EmployeeDocumentSlotId =
  | "resume"
  | "short_report"
  | "full_report"
  | "manager_report"
  | "executive_manager_report"
  | "violations_report"
  | "commission_reports"
  | "dashboard"
  | "attestation_report"
  | "attestation_brief_report";

export type EmployeeDocumentSlot = {
  id: EmployeeDocumentSlotId;
  title: string;
  description: string;
  available: boolean;
  /** Способ просмотра в приложении. */
  viewKind: "pdf" | "html" | "none";
};

export type EmployeeFolderFileSummary = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  categoryLabel: string;
  createdAt: string;
  uploadedBy: string;
};

export type EmployeeFolderSummary = {
  key: string;
  displayName: string;
  lastName: string | null;
  firstName: string | null;
  hasScreening: boolean;
  hasAudit: boolean;
  hasInterview: boolean;
  /** Есть прохождения / приглашения ПРОФ СБ + ПРОФ образование. */
  hasProfSbEducation: boolean;
  /** Есть прохождения теста на выгорание (Маслач). */
  hasBurnout: boolean;
  /** Есть прохождения конфиденциального скрининга направления к специалисту. */
  hasSpecialistScreening: boolean;
  /** Есть прохождения аттестации. */
  hasAttestation: boolean;
  lastActivityAt: string | null;
  screeningSessions: number;
  auditSessions: number;
  /** Число сохранённых прохождений ПРОФ СБ + образование. */
  profSbEducationSessionCount: number;
  /** Число сохранённых прохождений теста на выгорание. */
  burnoutSessionCount: number;
  /** Число сохранённых прохождений скрининга направления к специалисту. */
  specialistScreeningSessionCount: number;
  /** Число сохранённых прохождений аттестации. */
  attestationSessionCount: number;
  positionLevel: string | null;
  positionLevelLabel: string | null;
  /** Должность из последнего приглашения с профилем (ТЗ этап 3.4). */
  positionProfileLabel: string | null;
  birthDate: string | null;
  pendingInvite: boolean;
  middleName: string | null;
  lifecycleStatus: CandidateLifecycleStatus | null;
  isArchived: boolean;
  /** Папка audit: с несколькими разными кодами — возможны тёзки. */
  possibleNameCollision?: boolean;
};

export type EmployeeFolderDetail = EmployeeFolderSummary & {
  documents: ReadonlyArray<EmployeeDocumentSlot>;
  dashboardPreview: {
    criticalIndicators: ReadonlyArray<string>;
    yearOverYearNote: string;
    profileSummary: string;
    applicableMotivation: string;
  };
  /** Данные для графиков и визуальных блоков дашборда. */
  dashboardVisual: EmployeeDashboardVisual;
  /** Записи в папке (для управления данными администратором). */
  dataItems: ReadonlyArray<EmployeeFolderDataItem>;
  /** Сессии с готовыми отчётами для просмотра. */
  reportSessions: ReadonlyArray<{
    sessionId: string;
    source: "screening" | "audit";
    label: string;
    createdAt: string;
  }>;
  /** Прохождения теста на выгорание (Маслач). */
  burnoutSessions: ReadonlyArray<{
    sessionId: string;
    label: string;
    createdAt: string;
    classicBurnout: boolean;
    hasConcerningScale: boolean;
  }>;
  /** Прохождения скрининга направления к специалисту. */
  specialistScreeningSessions: ReadonlyArray<{
    sessionId: string;
    label: string;
    createdAt: string;
    referralSuggested: boolean;
    phq9Item9Positive: boolean;
  }>;
  /** Прохождения аттестации. */
  attestationSessions: ReadonlyArray<{
    sessionId: string;
    label: string;
    createdAt: string;
    hasReport: boolean;
    hasBriefReport: boolean;
  }>;
  /** Прохождения анкеты ПРОФ СБ + ПРОФ образование. */
  profSbEducationSessions: ReadonlyArray<{
    sessionId: string;
    label: string;
    createdAt: string;
    pendingMethodology: boolean;
    hasQuestionnaireData: boolean;
  }>;
  /**
   * Приглашения, помеченные «Пройден» без сохранённых ответов/отчёта.
   * Показываем в папке явно, чтобы не искать «пропавший» тест.
   */
  markedCompleteWithoutReport: ReadonlyArray<{
    testKind: string;
    testKindLabel: string;
    accessCode: string;
    usedAt: string;
  }>;
  /** Файлы, загруженные вручную в папку. */
  uploadedFiles: ReadonlyArray<EmployeeFolderFileSummary>;
};

export type EmployeeFolderDataKind =
  | "screening"
  | "audit"
  | "invite"
  | "burnout"
  | "profSbEducation"
  | "specialistScreening"
  | "attestation";

export type EmployeeFolderDataItem = {
  kind: EmployeeFolderDataKind;
  id: string;
  label: string;
  createdAt: string;
};

export const EMPLOYEE_DOCUMENT_SLOTS: ReadonlyArray<{
  id: EmployeeDocumentSlotId;
  title: string;
  description: string;
}> = [
  {
    id: "resume",
    title: "Резюме",
    description: "Резюме соискателя после скрининга и собеседования.",
  },
  {
    id: "short_report",
    title: "Короткий отчёт",
    description: "Сводка для руководителя.",
  },
  {
    id: "full_report",
    title: "Объёмный отчёт",
    description: "Полный отчёт для HrD.",
  },
  {
    id: "manager_report",
    title: "Отчёт для руководителя",
    description: "Отдельный PDF с краткими выводами и заключением для руководителя.",
  },
  {
    id: "executive_manager_report",
    title: "Экспертный отчёт (собственник/HRD)",
    description:
      "Развёрнутый экспертный отчёт для собственника и HRD: потенциал, риски, загрузка и HR-анализ по 14 направлениям.",
  },
  {
    id: "violations_report",
    title: "Отчёт по нарушениям",
    description:
      "Звуковые и видеонарушения при прохождении тестов с прокторингом: время (МСК), снимки и записи звука.",
  },
  {
    id: "commission_reports",
    title: "Отчёты комиссии",
    description: "Оценочная карта комиссии по найму (скрининг + собеседование).",
  },
  {
    id: "dashboard",
    title: "Дашборд по сотруднику",
    description:
      "Критические показатели, динамика год к году, профиль и применимая мотивация.",
  },
  {
    id: "attestation_report",
    title: "Отчёт по аттестации",
    description: "Сводные баллы по блокам аттестации и кодирование Розенцвейга.",
  },
  {
    id: "attestation_brief_report",
    title: "Отчёт по аттестации — краткая версия",
    description:
      "Конфиденциальный отчёт для непосредственного руководителя: главное, таблица показателей, плюсы/минусы, действия.",
  },
];

/**
 * Нормализует имя профиля скрининга в ключ папки.
 */
export function screeningProfileToFolderKey(profileName: string): string {
  return profileName.trim().toLowerCase().replace(/\s+/g, " ");
}
