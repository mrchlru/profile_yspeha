"use client";

import React, { useCallback, useEffect, useState } from "react";

import {
  adminInputClass,
  adminPanelCardClass,
  adminPanelMutedTextClass,
  adminPanelSectionTitleClass,
  adminPrimaryButtonClass,
  adminSecondaryButtonClass,
} from "@/lib/admin/adminPanelTheme";
import { formatAdminDateTimeShort } from "@/lib/datetime/adminDateFormat";
import type { PositionReportAiPayload } from "@/lib/employeeAssessmentReport/fit/positionReportAiSchema";
import { positionFitVerdictLabelRu } from "@/lib/employeeAssessmentReport/fit/positionFitVerdictLabels";

type FitListItem = {
  id: string;
  createdAt: string;
  updatedAt?: string;
  status: string;
  positionTitle: string;
  positionVersion: number;
  fit_percent: number | null;
  verdict: string;
  final: boolean;
  hasReportText: boolean;
  error: string | null;
};

type PublishedOption = {
  id: string;
  title: string;
  version: number;
};

type FitDetail = {
  id: string;
  status: string;
  error: string | null;
  document: {
    header: {
      personDisplayName: string;
      positionTitle: string;
      reportDateLabel: string;
    };
    ai: PositionReportAiPayload;
    verdictLabel: string;
    fit: { fit_percent: number | null; final: boolean; verdict: string };
    coverageLine: string;
    requirementGroups?: {
      must: ReadonlyArray<{ label: string; result: string; statusCode: string }>;
    };
    triggeredStopFactorLabels?: ReadonlyArray<string>;
    statusCounters?: {
      met: number;
      partial: number;
      not_met: number;
      unknown: number;
      totalCounted: number;
    };
    chartRows?: ReadonlyArray<{
      label: string;
      status: string;
      normLabel: string;
      resultLabel: string;
    }>;
  };
};

const STATUS_LABELS: Record<string, string> = {
  computed: "Считаем заключение…",
  done: "Готово",
  failed: "Готово",
};

function fileNameFromDisposition(disposition: string): string | null {
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function downloadFitExport(reportId: string, kind: "pdf" | "docx"): Promise<void> {
  const path =
    kind === "pdf"
      ? `/api/admin/employee-assessment-report/position-fit-reports/${encodeURIComponent(reportId)}/export-pdf`
      : `/api/admin/employee-assessment-report/position-fit-reports/${encodeURIComponent(reportId)}/export-docx`;
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Не удалось скачать файл");
  }
  const blob = await res.blob();
  const fileName =
    fileNameFromDisposition(res.headers.get("Content-Disposition") ?? "") ??
    (kind === "pdf" ? "sootvetstvie.pdf" : "sootvetstvie.docx");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export type EmployeePositionFitPanelProps = {
  folderKey: string;
};

/**
 * Соответствие должности: расчёт fit, заключение ИИ, выгрузка PDF/Word.
 */
export function EmployeePositionFitPanel({
  folderKey,
}: EmployeePositionFitPanelProps): React.ReactElement {
  const [items, setItems] = useState<FitListItem[]>([]);
  const [options, setOptions] = useState<PublishedOption[]>([]);
  const [positionProfileId, setPositionProfileId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<FitDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const loadReports = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/employee-assessment-report/position-fit-reports?folderKey=${encodeURIComponent(folderKey)}`,
        { cache: "no-store" }
      );
      const body = (await res.json()) as { items?: FitListItem[] };
      if (res.ok && body.items) {
        setItems(body.items);
      }
    } finally {
      setLoading(false);
    }
  }, [folderKey]);

  const loadDetail = useCallback(async (reportId: string): Promise<void> => {
    setDetailLoading(true);
    setRowError(null);
    try {
      const res = await fetch(
        `/api/admin/employee-assessment-report/position-fit-reports/${encodeURIComponent(reportId)}`,
        { cache: "no-store" }
      );
      const body = (await res.json()) as FitDetail & { error?: string };
      if (!res.ok) {
        setRowError(body.error ?? "Не удалось загрузить заключение");
        setDetail(null);
        return;
      }
      setDetail(body);
    } catch {
      setRowError("Сеть недоступна");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
    void (async () => {
      const res = await fetch("/api/admin/position-profiles/published-options", {
        cache: "no-store",
      });
      const body = (await res.json()) as { items?: PublishedOption[] };
      if (res.ok && body.items) {
        setOptions(body.items);
      }
    })();
  }, [loadReports]);

  useEffect(() => {
    if (expandedId) {
      void loadDetail(expandedId);
    } else {
      setDetail(null);
    }
  }, [expandedId, loadDetail]);

  async function runFit(): Promise<void> {
    if (!positionProfileId) {
      setError("Выберите должность");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/employee-assessment-report/position-fit-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderKey, positionProfileId }),
      });
      const body = (await res.json()) as { error?: string; result?: { fit_percent: number | null } };
      if (!res.ok) {
        setError(body.error ?? "Не удалось посчитать");
        return;
      }
      setMessage(
        body.result?.fit_percent !== null && body.result?.fit_percent !== undefined
          ? `Расчёт сохранён: ${String(body.result.fit_percent)}%`
          : "Расчёт сохранён"
      );
      await loadReports();
    } catch {
      setError("Сеть недоступна");
    } finally {
      setBusy(false);
    }
  }

  async function regenerateLlm(reportId: string): Promise<void> {
    setRowBusyId(reportId);
    setRowError(null);
    setItems((prev) =>
      prev.map((row) => (row.id === reportId ? { ...row, status: "computed", error: null } : row))
    );
    try {
      const res = await fetch(
        `/api/admin/employee-assessment-report/position-fit-reports/${encodeURIComponent(reportId)}/regenerate-llm`,
        { method: "POST" }
      );
      const body = (await res.json()) as { error?: string; status?: string };
      if (!res.ok) {
        setRowError("Не удалось обновить текст. Показан актуальный расчёт.");
      }
      await loadReports();
      if (expandedId === reportId) {
        await loadDetail(reportId);
      }
    } catch {
      setRowError("Сеть недоступна");
      await loadReports();
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleExport(reportId: string, kind: "pdf" | "docx"): Promise<void> {
    setRowBusyId(reportId);
    setRowError(null);
    try {
      await downloadFitExport(reportId, kind);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : "Ошибка выгрузки");
    } finally {
      setRowBusyId(null);
    }
  }

  function toggleExpand(reportId: string): void {
    setExpandedId((prev) => (prev === reportId ? null : reportId));
  }

  return (
    <section className={`space-y-4 px-6 py-5 sm:px-8 ${adminPanelCardClass}`} id="position-fit">
      <div>
        <h3 className={adminPanelSectionTitleClass}>Соответствие должности</h3>
        <p className={`mt-1 max-w-xl ${adminPanelMutedTextClass}`}>
          Процент и вердикт по текущим результатам. PDF и Word — полное заключение.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[220px] flex-1 space-y-1">
          <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Должность для расчёта</span>
          <select
            className={adminInputClass}
            value={positionProfileId}
            disabled={busy || options.length === 0}
            onChange={(e) => setPositionProfileId(e.target.value)}
          >
            <option value="">Выберите…</option>
            {options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.title} (v{String(opt.version)})
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={adminPrimaryButtonClass}
          disabled={busy || !positionProfileId}
          onClick={() => void runFit()}
        >
          {busy ? "Считаем…" : "Посчитать и сохранить"}
        </button>
      </div>

      {error ? (
        <p className="text-sm font-medium text-red-700/90" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className={`text-sm ${adminPanelMutedTextClass}`}>{message}</p> : null}

      {loading ? (
        <p className={adminPanelMutedTextClass}>Загрузка…</p>
      ) : items.length === 0 ? (
        <p className={adminPanelMutedTextClass}>
          Расчётов пока нет. После теста с выбранной должностью fit появится автоматически (очередь
          report_job).
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((row) => {
            const expanded = expandedId === row.id;
            const rowBusy = rowBusyId === row.id;
            return (
              <li
                key={row.id}
                className="rounded-xl border border-[var(--admin-border)] px-3 py-2 text-[14px]"
              >
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => toggleExpand(row.id)}
                >
                  <p className="font-medium text-[var(--admin-text)]">
                    {row.positionTitle} (v{String(row.positionVersion)})
                    {row.fit_percent !== null ? ` — ${String(row.fit_percent)}%` : ""}
                  </p>
                  <p className={`text-[13px] ${adminPanelMutedTextClass}`}>
                    {positionFitVerdictLabelRu(row.verdict)}
                    {!row.final ? " · вердикт не окончательный" : ""} ·{" "}
                    {formatAdminDateTimeShort(row.updatedAt ?? row.createdAt)}
                  </p>
                  <p className={`mt-0.5 text-[12px] ${adminPanelMutedTextClass}`}>
                    {STATUS_LABELS[row.status] ?? row.status}
                  </p>
                </button>

                {expanded ? (
                  <div className="mt-3 space-y-3 border-t border-[var(--admin-border)] pt-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={adminSecondaryButtonClass}
                        disabled={rowBusy}
                        onClick={() => void regenerateLlm(row.id)}
                      >
                        {rowBusy ? "Ждём…" : "Сформировать заново"}
                      </button>
                      <button
                        type="button"
                        className={adminSecondaryButtonClass}
                        disabled={rowBusy || !row.hasReportText}
                        onClick={() => void handleExport(row.id, "pdf")}
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        className={adminSecondaryButtonClass}
                        disabled={rowBusy || !row.hasReportText}
                        onClick={() => void handleExport(row.id, "docx")}
                      >
                        Word
                      </button>
                    </div>
                    {rowError ? (
                      <p className="text-sm text-red-700/90" role="alert">
                        {rowError}
                      </p>
                    ) : null}
                    {detailLoading ? (
                      <p className={adminPanelMutedTextClass}>Загрузка текста…</p>
                    ) : detail && detail.id === row.id ? (
                      <FitReportPreview detail={detail} />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type PreviewProps = { detail: FitDetail };

function FitReportPreview({ detail }: PreviewProps): React.ReactElement {
  const { ai, verdictLabel, fit, coverageLine, statusCounters, requirementGroups } =
    detail.document;
  const failedMust = (requirementGroups?.must ?? []).filter(
    (row) => row.statusCode === "not_met" || row.statusCode === "partial"
  );
  const stopLabels = detail.document.triggeredStopFactorLabels ?? [];
  return (
    <div className={`space-y-2 text-[13px] leading-relaxed ${adminPanelMutedTextClass}`}>
      <p>
        <span className="font-medium text-[var(--admin-text)]">Вердикт: </span>
        {verdictLabel}
        {fit.fit_percent !== null ? ` (${String(fit.fit_percent)}%)` : ""}
        {!fit.final ? " — предварительно" : ""}
      </p>
      <p>{coverageLine}</p>
      {statusCounters ? (
        <p className="rounded-lg border border-[var(--admin-border)] px-2 py-1.5 text-[12px]">
          Выполнено {String(statusCounters.met)} · частично {String(statusCounters.partial)} · не
          выполнено {String(statusCounters.not_met)} · нет данных {String(statusCounters.unknown)}
        </p>
      ) : null}
      {failedMust.length > 0 ? (
        <p className="text-[var(--admin-text)]">
          Обязательные:{" "}
          {failedMust.map((row) => `${row.label} — ${row.result}`).join("; ")}
        </p>
      ) : null}
      {stopLabels.length > 0 ? (
        <p className="text-[var(--admin-text)]">Стоп-факторы: {stopLabels.join(", ")}</p>
      ) : null}
      <p className="whitespace-pre-wrap text-[var(--admin-text)]">{ai.summary}</p>
    </div>
  );
}