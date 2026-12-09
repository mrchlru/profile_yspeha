"use client";

import React, { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/Button";
import {
  adminPanelMutedTextClass,
  adminPrimaryButtonClass,
  adminSecondaryMutedButtonClass,
} from "@/lib/admin/adminPanelTheme";
import type { OrphanSubmissionRow } from "@/lib/admin/listOrphanSubmissionsWithoutReport";
import { formatMoscowDateTime } from "@/lib/datetime/moscowTime";

export type OrphanSubmissionsPanelProps = {
  embedded?: boolean;
};

/**
 * Список прохождений без папки и без отчёта (только просмотр/выгрузка answers).
 */
export function OrphanSubmissionsPanel({
  embedded = false,
}: OrphanSubmissionsPanelProps): React.ReactElement {
  void embedded;
  const [items, setItems] = useState<ReadonlyArray<OrphanSubmissionRow>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/orphans", { cache: "no-store" });
      const body = (await res.json()) as { items?: OrphanSubmissionRow[]; error?: string };
      if (!res.ok) {
        setError(body.error ?? "Не удалось загрузить список.");
        setItems([]);
        return;
      }
      setItems(body.items ?? []);
    } catch {
      setError("Сеть недоступна. Попробуйте ещё раз.");
      setItems([]);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function downloadAnswers(row: OrphanSubmissionRow): Promise<void> {
    setError(null);
    try {
      const query = new URLSearchParams({ kind: row.kind, sessionId: row.sessionId });
      const res = await fetch(`/api/admin/orphans?${query.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Не удалось скачать answers.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        res.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/)?.[1]
          ? decodeURIComponent(
              res.headers.get("Content-Disposition")!.match(/filename\*=UTF-8''([^;]+)/)![1]!
            )
          : `orphan_${row.kind}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Сеть недоступна. Попробуйте ещё раз.");
    }
  }

  return (
    <div className="space-y-4">
      <p className={adminPanelMutedTextClass}>
        Сессии с ответами, у которых нет папки сотрудника и нет готового отчёта. Только просмотр и
        выгрузка JSON — ничего не удаляется.
      </p>

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          className={adminPrimaryButtonClass}
          disabled={busy}
          onClick={() => void load()}
        >
          {busy ? "Загрузка…" : "Обновить"}
        </Button>
      </div>

      {error ? (
        <p className="text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {!busy && items.length === 0 && !error ? (
        <p className={adminPanelMutedTextClass}>Потерянных сессий не найдено.</p>
      ) : null}

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-black/10">
          <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-black/10 text-[#8C8C8C]">
                <th className="px-3 py-2 font-bold">Тест</th>
                <th className="px-3 py-2 font-bold">ФИО</th>
                <th className="px-3 py-2 font-bold">Код</th>
                <th className="px-3 py-2 font-bold">Шаги/ключи</th>
                <th className="px-3 py-2 font-bold">Когда</th>
                <th className="px-3 py-2 font-bold">Session</th>
                <th className="px-3 py-2 font-bold" />
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={`${row.kind}-${row.sessionId}`} className="border-b border-black/5">
                  <td className="px-3 py-2 font-semibold text-[#5F5E5E]">{row.kindLabel}</td>
                  <td className="px-3 py-2 text-[#5F5E5E]">{row.personName || "—"}</td>
                  <td className="px-3 py-2 font-mono text-[12px] text-[#5F5E5E]">
                    {row.accessInviteCode ?? "—"}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-[#5F5E5E]">
                    {String(row.answerKeyCount)}
                  </td>
                  <td className="px-3 py-2 text-[#5F5E5E]">
                    {formatMoscowDateTime(row.createdAt)}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#8C8C8C]">
                    {row.sessionId.slice(0, 8)}…
                  </td>
                  <td className="px-3 py-2">
                    <Button
                      type="button"
                      className={adminSecondaryMutedButtonClass}
                      onClick={() => void downloadAnswers(row)}
                    >
                      JSON
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {items.length > 0 ? (
        <p className={adminPanelMutedTextClass}>
          Найдено: {String(items.length)}. Если есть код — в «Приглашениях» можно «Завершить
          прохождение», чтобы дособрать отчёт и привязать к папке.
        </p>
      ) : null}
    </div>
  );
}
