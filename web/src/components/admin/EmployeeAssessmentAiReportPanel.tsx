"use client";

import React, { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { AdminStatusChip } from "@/components/admin/ui/AdminUi";
import {
  adminPanelCardClass,
  adminPanelMutedTextClass,
  adminPanelSectionTitleClass,
} from "@/lib/admin/adminPanelTheme";
import type { EmployeeAssessmentAiReportV1 } from "@/lib/employeeAssessmentReport/types/aiReportTypes";

type ReportAudience = "hr_full" | "manager_brief" | "employee_feedback";

type PipelineResponse = {
  status: "ready" | "needs_review" | "failed";
  pdf_ready: boolean;
  review_issues?: string[];
  ai:
    | {
        ok: true;
        report: EmployeeAssessmentAiReportV1;
        model: string;
        provider: string;
      }
    | { ok: false; error: string };
  validation: { ok: boolean; errors?: string[] };
};

export type EmployeeAssessmentAiReportPanelProps = {
  folderKey: string;
};

/**
 * Генерация нового ИИ-отчёта по ScoreCard (этапы 4–6).
 */
export function EmployeeAssessmentAiReportPanel({
  folderKey,
}: EmployeeAssessmentAiReportPanelProps): React.ReactElement {
  const [audience, setAudience] = useState<ReportAudience>("hr_full");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [last, setLast] = useState<PipelineResponse | null>(null);
  const [profilesReady, setProfilesReady] = useState<boolean | null>(null);

  const loadProfilesHint = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch("/api/admin/employee-assessment-report/position-profiles", {
        cache: "no-store",
      });
      const body = (await res.json()) as { ready?: boolean };
      setProfilesReady(Boolean(body.ready));
    } catch {
      setProfilesReady(false);
    }
  }, []);

  useEffect(() => {
    void loadProfilesHint();
  }, [loadProfilesHint]);

  async function handleGenerate(): Promise<void> {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/employee-assessment-report/generate-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderKey, reportAudience: audience }),
      });
      const body = (await res.json()) as PipelineResponse & { error?: string };
      if (!res.ok) {
        setMessage(body.error ?? body.ai?.ok === false ? body.ai.error : "Ошибка генерации");
        return;
      }
      setLast(body);
      if (body.status === "ready") {
        setMessage("Отчёт согласован, можно скачать PDF.");
      } else if (body.status === "needs_review") {
        setMessage("Требуется проверка HR (needs_review).");
      } else {
        setMessage("Генерация не завершена.");
      }
    } catch {
      setMessage("Сеть недоступна.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadPdf(): Promise<void> {
    if (!last?.pdf_ready || !last.ai.ok) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/employee-assessment-report/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderKey,
          reportAudience: audience,
          report: last.ai.report,
          verificationStatus: "ready",
          modelLabel: `${last.ai.provider} · ${last.ai.model}`,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setMessage(err.error ?? "Не удалось сформировать PDF");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ai-report-${folderKey}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("Сеть недоступна.");
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadJson(): void {
    if (!last?.ai.ok) {
      return;
    }
    const blob = new Blob([JSON.stringify(last.ai.report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ai-report-${folderKey}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const statusTone =
    last?.status === "ready" ? "ok" : last?.status === "needs_review" ? "warn" : "neutral";

  return (
    <section className={`space-y-4 px-6 py-5 sm:px-8 ${adminPanelCardClass}`} id="ai-assessment">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className={adminPanelSectionTitleClass}>ИИ-отчёт по оценке (новый конвейер)</h3>
          <p className={`mt-1 max-w-xl ${adminPanelMutedTextClass}`}>
            ScoreCard → правила → ИИ (A) → валидатор → аудит (C) → PDF. Занимает несколько минут.
          </p>
        </div>
        {last ? <AdminStatusChip label={last.status} tone={statusTone} /> : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-[var(--admin-text-2)]">
          Вариант
          <select
            className="rounded-lg border border-black/10 bg-white px-2 py-1.5 text-[13px]"
            value={audience}
            onChange={(e) => setAudience(e.target.value as ReportAudience)}
            disabled={busy}
          >
            <option value="hr_full">Полный HR</option>
            <option value="manager_brief">Кратко руководителю</option>
            <option value="employee_feedback">Сотруднику</option>
          </select>
        </label>
        <Button type="button" variant="primary" disabled={busy} onClick={() => void handleGenerate()}>
          {busy ? "Генерация…" : last ? "Перегенерировать" : "Сгенерировать"}
        </Button>
        {last?.pdf_ready && last.ai.ok ? (
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void handleDownloadPdf()}>
              PDF
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={handleDownloadJson}>
              JSON
            </Button>
          </>
        ) : null}
      </div>

      {last?.ai.ok ? (
        <p className="text-[14px] leading-relaxed text-[var(--admin-text-2)]">
          {last.ai.report.summary.verdict.slice(0, 400)}
          {last.ai.report.summary.verdict.length > 400 ? "…" : ""}
        </p>
      ) : null}

      {last?.status === "needs_review" && last.review_issues && last.review_issues.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-[var(--admin-danger)]">
          {last.review_issues.slice(0, 8).map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}

      {profilesReady === false ? (
        <p className={`text-[13px] ${adminPanelMutedTextClass}`}>
          Соответствие должности (fit и вызов B) появится после загрузки профилей в{" "}
          <code className="text-[12px]">positionProfiles/catalog.json</code>.
        </p>
      ) : null}

      {message ? (
        <p className="text-[13px] font-medium text-[var(--admin-text-2)]" role="status">
          {message}
        </p>
      ) : null}
    </section>
  );
}