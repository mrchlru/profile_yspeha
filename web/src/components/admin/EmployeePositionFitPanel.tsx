"use client";

import React, { useCallback, useEffect, useState } from "react";

import {
  adminInputClass,
  adminPanelCardClass,
  adminPanelMutedTextClass,
  adminPanelSectionTitleClass,
  adminPrimaryButtonClass,
} from "@/lib/admin/adminPanelTheme";
import { formatAdminDateTimeShort } from "@/lib/datetime/adminDateFormat";

type FitListItem = {
  id: string;
  createdAt: string;
  status: string;
  positionTitle: string;
  positionVersion: number;
  fit_percent: number | null;
  verdict: string;
  final: boolean;
};

type PublishedOption = {
  id: string;
  title: string;
  version: number;
};

const VERDICT_LABELS: Record<string, string> = {
  fits: "Подходит",
  fits_with_conditions: "Подходит с условиями",
  does_not_fit: "Не подходит",
  insufficient_data: "Мало данных",
};

export type EmployeePositionFitPanelProps = {
  folderKey: string;
};

/**
 * Соответствие должности: сохранённые расчёты и пересчёт на другую должность (этап 4 / 3.6).
 */
export function EmployeePositionFitPanel({
  folderKey,
}: EmployeePositionFitPanelProps): React.ReactElement {
  const [items, setItems] = useState<FitListItem[]>([]);
  const [options, setOptions] = useState<PublishedOption[]>([]);
  const [positionProfileId, setPositionProfileId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <section className={`space-y-4 px-6 py-5 sm:px-8 ${adminPanelCardClass}`} id="position-fit">
      <div>
        <h3 className={adminPanelSectionTitleClass}>Соответствие должности</h3>
        <p className={`mt-1 max-w-xl ${adminPanelMutedTextClass}`}>
          Процент и вердикт считает код по ScoreCard. Можно пересчитать на другую должность — старые
          расчёты сохраняются.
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
          {items.map((row) => (
            <li
              key={row.id}
              className="rounded-xl border border-[var(--admin-border)] px-3 py-2 text-[14px]"
            >
              <p className="font-medium text-[var(--admin-text)]">
                {row.positionTitle} (v{String(row.positionVersion)})
                {row.fit_percent !== null ? ` — ${String(row.fit_percent)}%` : ""}
              </p>
              <p className={`text-[13px] ${adminPanelMutedTextClass}`}>
                {VERDICT_LABELS[row.verdict] ?? row.verdict}
                {!row.final ? " · вердикт не окончательный" : ""} ·{" "}
                {formatAdminDateTimeShort(row.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}