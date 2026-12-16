"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";

import { EmployeeDashboardCharts } from "@/components/admin/EmployeeDashboardCharts";
import { RegenerateDocumentReportButton } from "@/components/admin/RegenerateDocumentReportButton";
import { CandidateLifecycleButtons } from "@/components/admin/CandidateLifecycleButtons";
import { Button } from "@/components/Button";
import { EmployeeFolderAdminActions } from "@/components/admin/EmployeeFolderAdminActions";
import { EmployeeFolderFilesPanel } from "@/components/admin/EmployeeFolderFilesPanel";
import { SubtestSimilarityAlertsPanel } from "@/components/admin/SubtestSimilarityAlertsPanel";
import type { EmployeeFolderDetail, EmployeeDocumentSlot } from "@/lib/admin/employeeFolderTypes";
import { documentReportSourceCandidates } from "@/lib/admin/documentReportSource";
import {
  buildEmployeeFolderHref,
  buildFolderReportSessionKey,
  readFolderSelectedReportSession,
  writeFolderSelectedReportSession,
  type FolderSelectedReportSessionRef,
} from "@/lib/admin/folderSelectedReportSession";
import type {
  SubtestSimilarityAlert,
  SubtestSimilarityFolderSummary,
} from "@/lib/admin/similarityClusterTypes";
import type { EmployeeDashboardVisual } from "@/lib/admin/employeeDashboardTypes";
import { ADMIN_ROLE_ADMIN } from "@/lib/admin/adminRoles";
import { AdminFolderSectionNav } from "@/components/admin/AdminFolderSectionNav";
import { AdminStatusChip } from "@/components/admin/ui/AdminUi";
import {
  adminTextBackLinkClass,
  adminBadgeReadyClass,
  adminCompactPrimaryLinkClass,
  adminIconCircleButtonClass,
  adminFolderPersonNameClass,
  adminPanelCardClass,
  adminPanelMutedTextClass,
  adminPanelSectionTitleClass,
  adminSectionHeadingClass,
} from "@/lib/admin/adminPanelTheme";
import { formatPersonMetaLine, formatPersonName } from "@/lib/admin/formatPersonDisplay";
import { ExportFolderAnswersJsonButton } from "@/components/admin/ExportFolderAnswersJsonButton";
import { EmployeeAssessmentAiReportPanel } from "@/components/admin/EmployeeAssessmentAiReportPanel";
import { EmployeePositionFitPanel } from "@/components/admin/EmployeePositionFitPanel";
import { useAdminSession } from "@/hooks/useAdminSession";
import {
  ADMIN_EMPLOYEE_ASSESSMENT_LABEL,
  TEST_KIND_LABELS,
  TEST_KIND_ATTESTATION,
  TEST_KIND_BURNOUT,
  TEST_KIND_PROF_SB_EDUCATION,
  TEST_KIND_SCREENING,
  TEST_KIND_SPECIALIST_SCREENING,
} from "@/lib/access/testKinds";

/**
 * Карточка папки сотрудника с документами и дашбордом внизу страницы.
 */
export function EmployeeFolderView(): React.ReactElement {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const folderKey = decodeURIComponent(String(params.employeeKey ?? ""));
  const { session } = useAdminSession();
  const [folder, setFolder] = useState<EmployeeFolderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSessionKey, setSelectedSessionKey] = useState<string>("");
  const [similarityAlerts, setSimilarityAlerts] = useState<ReadonlyArray<SubtestSimilarityAlert>>([]);
  const [similaritySummary, setSimilaritySummary] = useState<SubtestSimilarityFolderSummary | null>(null);
  const [similarityThreshold, setSimilarityThreshold] = useState(65);
  const [similaritySoftThreshold, setSimilaritySoftThreshold] = useState(60);
  const [similarityCloseMinutes, setSimilarityCloseMinutes] = useState(30);
  const [similarityLoading, setSimilarityLoading] = useState(true);
  const isFullAdmin = session.status === "authenticated" && session.role === ADMIN_ROLE_ADMIN;
  const sessionIdFromUrl = searchParams.get("sessionId") ?? "";
  const sessionSourceFromUrl = searchParams.get("sessionSource") ?? "";

  const loadFolder = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/results?folderKey=${encodeURIComponent(folderKey)}`,
        { cache: "no-store" }
      );
      const body = (await res.json()) as { folder?: EmployeeFolderDetail; error?: string };
      if (!res.ok || !body.folder) {
        setError(body.error ?? "Папка не найдена.");
        setFolder(null);
        return;
      }
      setFolder(body.folder);
    } catch {
      setError("Сеть недоступна. Попробуйте ещё раз.");
      setFolder(null);
    } finally {
      setLoading(false);
    }
  }, [folderKey]);

  const loadSimilarityAlerts = useCallback(async (): Promise<void> => {
    if (!folderKey) {
      return;
    }
    setSimilarityLoading(true);
    try {
      const params = new URLSearchParams({ folderKey });
      const res = await fetch(`/api/admin/results/similarity?${params.toString()}`, {
        cache: "no-store",
      });
      const body = (await res.json()) as {
        alerts?: SubtestSimilarityAlert[];
        summary?: SubtestSimilarityFolderSummary;
        thresholdPercent?: number;
        softThresholdPercent?: number;
        closeCompletionMinutes?: number;
        error?: string;
      };
      if (!res.ok || !body.alerts) {
        setSimilarityAlerts([]);
        setSimilaritySummary(null);
        return;
      }
      setSimilarityAlerts(body.alerts);
      setSimilaritySummary(body.summary ?? null);
      if (typeof body.thresholdPercent === "number") {
        setSimilarityThreshold(body.thresholdPercent);
      }
      if (typeof body.softThresholdPercent === "number") {
        setSimilaritySoftThreshold(body.softThresholdPercent);
      }
      if (typeof body.closeCompletionMinutes === "number") {
        setSimilarityCloseMinutes(body.closeCompletionMinutes);
      }
    } catch {
      setSimilarityAlerts([]);
      setSimilaritySummary(null);
    } finally {
      setSimilarityLoading(false);
    }
  }, [folderKey]);

  useEffect(() => {
    if (folderKey) {
      void loadFolder();
      void loadSimilarityAlerts();
    }
  }, [folderKey, loadFolder, loadSimilarityAlerts]);

  useEffect(() => {
    if (!folder || folder.reportSessions.length === 0) {
      setSelectedSessionKey("");
      return;
    }
    const available = new Map(
      folder.reportSessions.map((item) => [
        buildFolderReportSessionKey(item.source, item.sessionId),
        item,
      ])
    );
    const fromUrl = _refFromUrl(sessionIdFromUrl, sessionSourceFromUrl, folder.reportSessions);
    const fromStorage = readFolderSelectedReportSession(folderKey);
    const fromStorageMatch =
      fromStorage &&
      available.has(buildFolderReportSessionKey(fromStorage.source, fromStorage.sessionId))
        ? fromStorage
        : _legacyMatchBySessionId(fromStorage?.sessionId ?? null, folder.reportSessions);
    const preferred =
      fromUrl ??
      fromStorageMatch ??
      ({
        source: folder.reportSessions[0].source,
        sessionId: folder.reportSessions[0].sessionId,
      } satisfies FolderSelectedReportSessionRef);

    const preferredKey = buildFolderReportSessionKey(preferred.source, preferred.sessionId);
    setSelectedSessionKey(preferredKey);
    writeFolderSelectedReportSession(folderKey, preferred);

    const urlKey = fromUrl
      ? buildFolderReportSessionKey(fromUrl.source, fromUrl.sessionId)
      : "";
    if (urlKey !== preferredKey) {
      router.replace(buildEmployeeFolderHref(folderKey, preferred), { scroll: false });
    }
  }, [folder, folderKey, router, sessionIdFromUrl, sessionSourceFromUrl]);

  const selectedSession = useMemo(() => {
    if (!folder || !selectedSessionKey) {
      return null;
    }
    return (
      folder.reportSessions.find(
        (item) => buildFolderReportSessionKey(item.source, item.sessionId) === selectedSessionKey
      ) ?? null
    );
  }, [folder, selectedSessionKey]);

  function handleSelectReportSession(
    item: EmployeeFolderDetail["reportSessions"][number]
  ): void {
    if (!folderKey || item.sessionId.length === 0) {
      return;
    }
    const ref: FolderSelectedReportSessionRef = {
      source: item.source,
      sessionId: item.sessionId,
    };
    const nextKey = buildFolderReportSessionKey(ref.source, ref.sessionId);
    setSelectedSessionKey(nextKey);
    writeFolderSelectedReportSession(folderKey, ref);
    router.replace(buildEmployeeFolderHref(folderKey, ref), { scroll: false });
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className={`space-y-3 px-6 py-6 ${adminPanelCardClass}`}>
          <p className={adminPanelMutedTextClass}>Загрузка папки сотрудника…</p>
        </div>
        <div className={`px-6 py-6 ${adminPanelCardClass}`}>
          <h3 className={adminPanelSectionTitleClass}>Дашборд по сотруднику</h3>
          <div className="mt-4">
            <EmployeeDashboardCharts visual={_emptyVisualForSkeleton()} loading />
          </div>
        </div>
      </div>
    );
  }

  if (error || !folder) {
    return (
      <div className={`space-y-4 px-6 py-6 ${adminPanelCardClass}`}>
        <p className="text-sm font-medium text-red-700/90">{error ?? "Папка не найдена."}</p>
        <Button type="button" variant="secondary" onClick={() => window.history.back()}>
          Назад
        </Button>
      </div>
    );
  }

  const reportDocuments = folder.documents.filter((doc) => doc.id !== "dashboard");
  const dashboardDoc = folder.documents.find((doc) => doc.id === "dashboard");
  const hasSessions =
    folder.burnoutSessions.length > 0 ||
    folder.specialistScreeningSessions.length > 0 ||
    folder.attestationSessions.length > 0 ||
    folder.profSbEducationSessions.length > 0 ||
    folder.reportSessions.length > 0;
  const hasRisks = !similarityLoading && similarityAlerts.length > 0 && similaritySummary !== null;
  const personName = formatPersonName(folder);
  const metaLine = formatPersonMetaLine(folder);

  return (
    <div className="mx-auto max-w-[920px] space-y-6">
      <Link href="/admin/results" className={adminTextBackLinkClass}>
        ‹ Результаты
      </Link>

      <div className="flex flex-wrap items-start gap-5">
        <span className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-[var(--admin-avatar-bg-side)] text-[26px] font-semibold text-[var(--admin-accent)]">
          {_folderInitials(folder)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className={adminFolderPersonNameClass}>{personName}</h2>
          {metaLine ? <p className="mt-2 text-[14px] text-[var(--admin-text-3)]">{metaLine}</p> : null}
          {folder.positionProfileLabel ? (
            <p className="mt-1 text-[14px] text-[var(--admin-text-3)]">
              Должность: {folder.positionProfileLabel}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <AdminStatusChip label="Результаты" tone="ok" />
            {folder.pendingInvite ? (
              <AdminStatusChip label="Ожидает скрининг" tone="warn" />
            ) : null}
            {isFullAdmin ? (
              <ExportFolderAnswersJsonButton folderKey={folderKey} className="ml-auto sm:ml-0" />
            ) : null}
          </div>
        </div>
      </div>

      {isFullAdmin ? (
        <>
          <EmployeePositionFitPanel folderKey={folderKey} />
          <EmployeeAssessmentAiReportPanel folderKey={folderKey} />
        </>
      ) : null}

      <AdminFolderSectionNav
        visible={{
          risks: hasRisks,
          dash: Boolean(dashboardDoc),
          sessions: hasSessions,
        }}
      />

      {folder.key.startsWith("candidate:") ? (
        <CandidateLifecycleButtons
          folderKey={folderKey}
          lifecycleStatus={folder.lifecycleStatus}
          context="results"
          onChanged={loadFolder}
        />
      ) : null}

      <section id="docs" className="space-y-4 scroll-mt-24">
        <h3 className={adminSectionHeadingClass}>Документы</h3>
        {folder.reportSessions.length > 0 ? (
          <div className={`px-5 py-4 ${adminPanelCardClass}`}>
            <p className={`${adminPanelMutedTextClass} mb-2`}>Дата прохождения:</p>
            <div className="flex flex-wrap gap-2">
              {folder.reportSessions.map((item) => {
                const itemKey = buildFolderReportSessionKey(item.source, item.sessionId);
                const active = selectedSessionKey === itemKey;
                return (
                  <button
                    key={itemKey}
                    type="button"
                    onClick={() => handleSelectReportSession(item)}
                    className={`rounded-full px-4 py-2 text-[13px] font-bold transition ${
                      active
                        ? "bg-[var(--admin-accent)] text-white shadow-[var(--admin-shadow-segment)]"
                        : "bg-[var(--admin-surface-muted)] text-[var(--admin-text-2)] ring-1 ring-[var(--admin-hairline)] hover:bg-[var(--admin-field)]"
                    }`}
                    aria-pressed={active}
                  >
                    {item.label}
                    <span className={`ml-2 text-[11px] font-semibold ${active ? "text-white/80" : "text-[var(--admin-text-3)]"}`}>
                      {item.source === "audit" ? "аудит" : "скрининг"}
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedSession ? (
              <p className={`mt-3 text-[13px] ${adminPanelMutedTextClass}`}>
                Отчёты ниже откроются для: {selectedSession.label}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {reportDocuments.length === 0 &&
          folder.specialistScreeningSessions.length === 0 &&
          folder.burnoutSessions.length === 0 &&
          folder.attestationSessions.length === 0 &&
          folder.profSbEducationSessions.length === 0 ? (
            <div className={`px-5 py-5 ${adminPanelCardClass}`}>
              <p className={adminPanelMutedTextClass}>
                Сформированных отчётов в папке пока нет. После прохождения тестирования здесь
                появятся карточки доступных отчётов.
              </p>
            </div>
          ) : null}
          {reportDocuments.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              folderKey={folderKey}
              reportSessions={folder.reportSessions}
              attestationSessions={folder.attestationSessions}
              selectedSession={selectedSession}
              onRegenerated={loadFolder}
            />
          ))}
          {folder.specialistScreeningSessions.map((session) => (
            <CompletedTestCard
              key={`spec-doc-${session.sessionId}`}
              title={TEST_KIND_LABELS[TEST_KIND_SPECIALIST_SCREENING]}
              description="PHQ-9, GAD-7, ASRS · конфиденциально"
              subtitle={session.label}
              href={`/admin/results/${encodeURIComponent(folderKey)}/specialist-screening/${encodeURIComponent(session.sessionId)}`}
              confidential
            />
          ))}
          {folder.burnoutSessions.map((session) => (
            <CompletedTestCard
              key={`burnout-doc-${session.sessionId}`}
              title={TEST_KIND_LABELS[TEST_KIND_BURNOUT]}
              description="Опросник Маслач"
              subtitle={session.label}
              href={`/admin/results/${encodeURIComponent(folderKey)}/burnout/${encodeURIComponent(session.sessionId)}`}
            />
          ))}
          {folder.attestationSessions.map((session) => (
            <CompletedTestCard
              key={`att-doc-${session.sessionId}`}
              title={TEST_KIND_LABELS[TEST_KIND_ATTESTATION]}
              description="Отчёт по прохождению аттестации"
              subtitle={session.label}
              href={`/admin/results/${encodeURIComponent(folderKey)}/attestation/${encodeURIComponent(session.sessionId)}`}
            />
          ))}
          {folder.profSbEducationSessions.map((session) => (
            <CompletedTestCard
              key={`prof-doc-${session.sessionId}`}
              title={TEST_KIND_LABELS[TEST_KIND_PROF_SB_EDUCATION]}
              description="Комплексная анкета"
              subtitle={session.label}
              href={`/admin/results/${encodeURIComponent(folderKey)}/prof-sb-education/${encodeURIComponent(session.sessionId)}`}
            />
          ))}
          {folder.markedCompleteWithoutReport.map((item) => (
            <div
              key={`empty-${item.testKind}-${item.accessCode}`}
              className={`flex min-h-[132px] flex-col px-5 py-5 ${adminPanelCardClass} bg-[#FFF8E8]`}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[17px] font-semibold text-[var(--admin-text)]">
                  {item.testKindLabel}
                </h3>
                <span className="rounded-full bg-[var(--admin-warn-bg)] px-3 py-1 text-[12px] font-semibold text-[var(--admin-warn)]">
                  Без отчёта
                </span>
              </div>
              <p className={`mt-2 flex-1 ${adminPanelMutedTextClass}`}>
                Приглашение отмечено «Пройден» ({item.usedAt}, код {item.accessCode}), но
                сохранённых ответов нет — в папке нечему открыть. Нужно реальное прохождение
                или сброс статуса в приглашениях.
              </p>
            </div>
          ))}
        </div>
      </section>

      {hasSessions ? (
        <section id="sessions" className="space-y-3 scroll-mt-24">
          <h3 className={adminSectionHeadingClass}>Прохождения</h3>
          <div className={`overflow-hidden ${adminPanelCardClass}`}>
            <ul className="divide-y divide-[var(--admin-hairline)]">
              {folder.reportSessions.map((session) => (
                <SessionRow
                  key={`report-${session.sessionId}-${session.source}`}
                  title={
                    session.source === "audit"
                      ? ADMIN_EMPLOYEE_ASSESSMENT_LABEL
                      : TEST_KIND_LABELS[TEST_KIND_SCREENING]
                  }
                  subtitle={session.label}
                  href={`/admin/results/${encodeURIComponent(folderKey)}/report/${session.source === "audit" ? "full_report" : "short_report"}?sessionId=${encodeURIComponent(session.sessionId)}&sessionSource=${encodeURIComponent(session.source)}`}
                  actionLabel="Открыть"
                  done
                />
              ))}
              {folder.burnoutSessions.map((session) => (
                <SessionRow
                  key={`burnout-${session.sessionId}`}
                  title={TEST_KIND_LABELS[TEST_KIND_BURNOUT]}
                  subtitle={session.label}
                  href={`/admin/results/${encodeURIComponent(folderKey)}/burnout/${encodeURIComponent(session.sessionId)}`}
                  actionLabel="Интерпретация"
                />
              ))}
              {folder.attestationSessions.map((session) => (
                <SessionRow
                  key={`att-${session.sessionId}`}
                  title={TEST_KIND_LABELS[TEST_KIND_ATTESTATION]}
                  subtitle={session.label}
                  href={`/admin/results/${encodeURIComponent(folderKey)}/attestation/${encodeURIComponent(session.sessionId)}`}
                  actionLabel="Отчёт"
                  done={session.hasReport}
                />
              ))}
              {folder.specialistScreeningSessions.map((session) => (
                <SessionRow
                  key={`spec-${session.sessionId}`}
                  title={TEST_KIND_LABELS[TEST_KIND_SPECIALIST_SCREENING]}
                  subtitle={session.label}
                  href={`/admin/results/${encodeURIComponent(folderKey)}/specialist-screening/${encodeURIComponent(session.sessionId)}`}
                  actionLabel="Отчёт"
                  confidential
                />
              ))}
              {folder.profSbEducationSessions.map((session) => (
                <SessionRow
                  key={`prof-${session.sessionId}`}
                  title={TEST_KIND_LABELS[TEST_KIND_PROF_SB_EDUCATION]}
                  subtitle={session.label}
                  href={`/admin/results/${encodeURIComponent(folderKey)}/prof-sb-education/${encodeURIComponent(session.sessionId)}`}
                  actionLabel="Результат"
                />
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section id="files" className="scroll-mt-24">
        <EmployeeFolderFilesPanel
          folderKey={folderKey}
          files={folder.uploadedFiles}
          isFullAdmin={isFullAdmin}
          onChanged={loadFolder}
        />
      </section>

      {dashboardDoc ? (
        <section id="dash" className="scroll-mt-24">
          <EmployeeDashboardPanel
            doc={dashboardDoc}
            visual={folder.dashboardVisual}
            folderKey={folderKey}
            onRegenerated={loadFolder}
          />
        </section>
      ) : null}

      {hasRisks ? (
        <section id="risks" className="scroll-mt-24">
          <SubtestSimilarityAlertsPanel
            thresholdPercent={similarityThreshold}
            softThresholdPercent={similaritySoftThreshold}
            closeCompletionMinutes={similarityCloseMinutes}
            summary={similaritySummary}
            alerts={similarityAlerts}
            loading={similarityLoading}
            variant="folder"
          />
        </section>
      ) : (
        <div id="risks" className="hidden" aria-hidden />
      )}

      {isFullAdmin ? (
        <section id="danger" className="scroll-mt-24 pt-4">
          <EmployeeFolderAdminActions
            folderKey={folderKey}
            displayName={folder.displayName}
            dataItems={folder.dataItems}
            onDataChanged={loadFolder}
            variant="dangerZone"
          />
        </section>
      ) : null}
    </div>
  );
}

function EmployeeDashboardPanel({
  doc,
  visual,
  folderKey,
  onRegenerated,
}: {
  doc: EmployeeDocumentSlot;
  visual: EmployeeFolderDetail["dashboardVisual"];
  folderKey: string;
  onRegenerated: () => void | Promise<void>;
}): React.ReactElement {
  const dashboardSessionId = visual.sessionId ?? "";
  return (
    <div className={`space-y-4 px-6 py-6 ${adminPanelCardClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className={adminPanelSectionTitleClass}>{doc.title}</h3>
        {dashboardSessionId ? (
          <RegenerateDocumentReportButton
            folderKey={folderKey}
            sessionId={dashboardSessionId}
            kind="folder_document"
            documentId="dashboard"
            label="↻"
            className={adminIconCircleButtonClass}
            onSuccess={onRegenerated}
          />
        ) : null}
      </div>
      <EmployeeDashboardCharts visual={visual} />
    </div>
  );
}

function DocumentCard({
  doc,
  folderKey,
  reportSessions,
  attestationSessions,
  selectedSession,
  onRegenerated,
}: {
  doc: EmployeeDocumentSlot;
  folderKey: string;
  reportSessions: EmployeeFolderDetail["reportSessions"];
  attestationSessions: EmployeeFolderDetail["attestationSessions"];
  selectedSession: EmployeeFolderDetail["reportSessions"][number] | null;
  onRegenerated: () => void | Promise<void>;
}): React.ReactElement {
  const reportHref = _buildDocumentReportHref(
    doc,
    folderKey,
    reportSessions,
    attestationSessions,
    selectedSession
  );
  const regenerateTarget = _resolveDocumentRegenerateTarget(
    doc,
    folderKey,
    reportSessions,
    attestationSessions,
    selectedSession
  );

  const unavailable = !doc.available || doc.viewKind === "none";
  const isLocked =
    doc.id === "attestation_brief_report" || doc.id === "commission_reports";

  return (
    <div
      className={`flex min-h-[132px] flex-col px-5 py-5 ${adminPanelCardClass} ${
        unavailable ? "bg-[#EEEEF1]" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[17px] font-semibold text-[var(--admin-text)]">{doc.title}</h3>
        <div className="flex items-center gap-2">
          {isLocked ? (
            <span className="text-[var(--admin-text-3)]" title="Конфиденциально" aria-label="Конфиденциально">
              🔒
            </span>
          ) : null}
          {doc.available ? (
            <span className={adminBadgeReadyClass}>Готов</span>
          ) : (
            <span className="rounded-full bg-[var(--admin-neutral-bg)] px-3 py-1 text-[12px] font-semibold text-[var(--admin-neutral)]">
              Нет данных
            </span>
          )}
        </div>
      </div>
      <p className={`mt-2 flex-1 ${adminPanelMutedTextClass}`}>{doc.description}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {reportHref && !unavailable ? (
          reportHref.startsWith("/api/") ? (
            <a href={reportHref} className={adminCompactPrimaryLinkClass}>
              Скачать Word
            </a>
          ) : (
            <Link href={reportHref} className={adminCompactPrimaryLinkClass}>
              Открыть
            </Link>
          )
        ) : null}
        {regenerateTarget ? (
          <RegenerateDocumentReportButton
            folderKey={folderKey}
            sessionId={regenerateTarget.sessionId}
            kind={regenerateTarget.kind}
            documentId={regenerateTarget.documentId}
            className="rounded-full bg-white/80 px-4 py-2 text-[13px] font-bold text-[#5F5E5E] shadow-[0px_2px_12px_0px_rgba(0,0,0,0.12)] disabled:opacity-50"
            onSuccess={onRegenerated}
          />
        ) : null}
      </div>
    </div>
  );
}

function _resolveDocumentRegenerateTarget(
  doc: EmployeeDocumentSlot,
  folderKey: string,
  reportSessions: EmployeeFolderDetail["reportSessions"],
  attestationSessions: EmployeeFolderDetail["attestationSessions"],
  selectedSession: EmployeeFolderDetail["reportSessions"][number] | null
):
  | {
      sessionId: string;
      kind: "folder_document" | "attestation";
      documentId?: EmployeeDocumentSlot["id"];
    }
  | null {
  if (!doc.available || doc.viewKind === "none") {
    return null;
  }
  if (doc.id === "resume" || doc.id === "commission_reports") {
    return null;
  }
  if (doc.id === "attestation_report" || doc.id === "attestation_brief_report") {
    const latest = attestationSessions[0];
    if (!latest) {
      return null;
    }
    return { sessionId: latest.sessionId, kind: "attestation" };
  }
  if (doc.id === "violations_report") {
    return {
      sessionId: "folder",
      kind: "folder_document",
      documentId: "violations_report",
    };
  }
  const session = _resolveSelectedReportSession(
    doc.id,
    folderKey,
    reportSessions,
    selectedSession
  );
  if (!session) {
    return null;
  }
  return {
    sessionId: session.sessionId,
    kind: "folder_document",
    documentId: doc.id,
  };
}

function _buildDocumentReportHref(
  doc: EmployeeDocumentSlot,
  folderKey: string,
  reportSessions: EmployeeFolderDetail["reportSessions"],
  attestationSessions: EmployeeFolderDetail["attestationSessions"],
  selectedSession: EmployeeFolderDetail["reportSessions"][number] | null
): string | null {
  if (!doc.available || doc.viewKind === "none") {
    return null;
  }

  if (doc.id === "attestation_report") {
    const latest = attestationSessions[0];
    if (!latest) {
      return null;
    }
    return `/admin/results/${encodeURIComponent(folderKey)}/attestation/${encodeURIComponent(latest.sessionId)}`;
  }

  if (doc.id === "attestation_brief_report") {
    const latest = attestationSessions.find((session) => session.hasBriefReport) ?? attestationSessions[0];
    if (!latest) {
      return null;
    }
    const query = new URLSearchParams({ folderKey, sessionId: latest.sessionId });
    return `/api/admin/attestation-report/brief-docx?${query.toString()}`;
  }

  // Отчёт по нарушениям строится по всей папке (proctor), а не по audit/screening-сессии.
  if (doc.id === "violations_report") {
    const query = new URLSearchParams({ sessionId: "folder" });
    return `/admin/results/${encodeURIComponent(folderKey)}/report/${encodeURIComponent(doc.id)}?${query.toString()}`;
  }

  const session = _resolveSelectedReportSession(
    doc.id,
    folderKey,
    reportSessions,
    selectedSession
  );
  if (!session) {
    return null;
  }

  const query = new URLSearchParams({
    sessionId: session.sessionId,
    sessionSource: session.source,
  });
  return `/admin/results/${encodeURIComponent(folderKey)}/report/${encodeURIComponent(doc.id)}?${query.toString()}`;
}

function _resolveSelectedReportSession(
  documentId: EmployeeDocumentSlot["id"],
  folderKey: string,
  reportSessions: EmployeeFolderDetail["reportSessions"],
  selectedSession: EmployeeFolderDetail["reportSessions"][number] | null
): EmployeeFolderDetail["reportSessions"][number] | null {
  const sources = documentReportSourceCandidates(documentId, folderKey);
  if (selectedSession && sources.includes(selectedSession.source)) {
    const exact = reportSessions.find(
      (item) =>
        item.sessionId === selectedSession.sessionId && item.source === selectedSession.source
    );
    if (exact) {
      return exact;
    }
  }
  return (
    sources
      .map((source) => reportSessions.find((item) => item.source === source))
      .find((item): item is NonNullable<typeof item> => Boolean(item)) ?? null
  );
}

function _refFromUrl(
  sessionId: string,
  sessionSource: string,
  reportSessions: EmployeeFolderDetail["reportSessions"]
): FolderSelectedReportSessionRef | null {
  if (!sessionId) {
    return null;
  }
  if (sessionSource === "audit" || sessionSource === "screening") {
    const exact = reportSessions.find(
      (item) => item.sessionId === sessionId && item.source === sessionSource
    );
    if (exact) {
      return { source: exact.source, sessionId: exact.sessionId };
    }
  }
  return _legacyMatchBySessionId(sessionId, reportSessions);
}

function _legacyMatchBySessionId(
  sessionId: string | null,
  reportSessions: EmployeeFolderDetail["reportSessions"]
): FolderSelectedReportSessionRef | null {
  if (!sessionId) {
    return null;
  }
  const matches = reportSessions.filter((item) => item.sessionId === sessionId);
  if (matches.length === 0) {
    return null;
  }
  const preferred =
    matches.find((item) => item.source === "audit") ?? matches[0] ?? null;
  if (!preferred) {
    return null;
  }
  return { source: preferred.source, sessionId: preferred.sessionId };
}

type SessionRowProps = {
  title: string;
  subtitle: string;
  href: string;
  actionLabel: string;
  done?: boolean;
  confidential?: boolean;
};

function SessionRow({
  title,
  subtitle,
  href,
  actionLabel,
  done = true,
  confidential = false,
}: SessionRowProps): React.ReactElement {
  return (
    <li>
      <Link
        href={href}
        className="flex flex-wrap items-center gap-3 px-4 py-4 transition hover:bg-[var(--admin-accent-tint-2)] sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold text-[var(--admin-text)]">
            {title}
            {confidential ? (
              <span className="ml-2 text-[13px] font-normal text-[var(--admin-text-3)]">🔒</span>
            ) : null}
          </p>
          <p className="mt-0.5 text-[13px] text-[var(--admin-text-3)]">{subtitle}</p>
        </div>
        {done ? <AdminStatusChip label="Завершено" tone="ok" /> : null}
        <span className={adminCompactPrimaryLinkClass}>{actionLabel}</span>
        <span className="text-[var(--admin-chevron)]" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}

function CompletedTestCard({
  title,
  description,
  subtitle,
  href,
  confidential = false,
}: {
  title: string;
  description: string;
  subtitle: string;
  href: string;
  confidential?: boolean;
}): React.ReactElement {
  return (
    <div className={`flex min-h-[132px] flex-col px-5 py-5 ${adminPanelCardClass}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[17px] font-semibold text-[var(--admin-text)]">
          {title}
          {confidential ? (
            <span className="ml-2 text-[13px] font-normal text-[var(--admin-text-3)]" title="Конфиденциально">
              🔒
            </span>
          ) : null}
        </h3>
        <span className={adminBadgeReadyClass}>Готов</span>
      </div>
      <p className={`mt-2 flex-1 ${adminPanelMutedTextClass}`}>{description}</p>
      <p className="mt-1 text-[13px] text-[var(--admin-text-3)]">{subtitle}</p>
      <div className="mt-4">
        <Link href={href} className={adminCompactPrimaryLinkClass}>
          Открыть
        </Link>
      </div>
    </div>
  );
}

function _folderInitials(folder: EmployeeFolderDetail): string {
  const a = folder.lastName?.trim().charAt(0) ?? "";
  const b = folder.firstName?.trim().charAt(0) ?? "";
  const pair = `${a}${b}`.toUpperCase();
  if (pair) {
    return pair;
  }
  return folder.displayName.trim().charAt(0).toUpperCase() || "?";
}

function _emptyVisualForSkeleton(): EmployeeDashboardVisual {
  return {
    sessionId: null,
    sessionLabel: null,
    previousSessionLabel: null,
    hasData: false,
    hasPrevious: false,
    criticalAlerts: [],
    kpiCards: [],
    radar: null,
    gauges: [],
    profileMetrics: [],
    testCards: [],
    strengths: [],
    growthZones: [],
    intelligence: null,
    yoy: null,
    profileSummary: "",
    motivationSummary: "",
    sectarianSection: null,
  };
}
