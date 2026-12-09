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
 * Список прохождений/кодов без отчёта (просмотр и выгрузка answers).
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
    if (row.kind === "invite_used_empty") {
      return;
    }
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
      const matched = res.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/);
      anchor.download = matched?.[1]
        ? decodeURIComponent(matched[1])
        : `orphan_${row.kind}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Сеть недоступна. Попробуйте ещё раз.");
    }
  }

  const withAnswers = items.filter((row) => row.kind !== "invite_used_empty").length;
  const emptyInvites = items.length - withAnswers;

  return (
    <div className="space-y-4">
      <p className={adminPanelMutedTextClass}>
        1) сессии с ответами, но без готового отчёта (даже если папка уже есть); 2) коды «Пройден»
        без answers. Только просмотр/JSON — ничего не удаляется.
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
        <p className={adminPanelMutedTextClass}>Потерянных записей не найдено.</p>
      ) : null}

      {items.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-black/10">
          <table className="w-full min-w-[860px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-black/10 text-[#8C8C8C]">
                <th className="px-3 py-2 font-bold">Тест</th>
                <th className="px-3 py-2 font-bold">ФИО</th>
                <th className="px-3 py-2 font-bold">Код</th>
                <th className="px-3 py-2 font-bold">Папка</th>
                <th className="px-3 py-2 font-bold">Ключи</th>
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
                  <td className="px-3 py-2 text-[12px] text-[#5F5E5E]">
                    {row.unbound ? "нет" : "есть"}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-[#5F5E5E]">
                    {String(row.answerKeyCount)}
                  </td>
                  <td className="px-3 py-2 text-[#5F5E5E]">
                    {formatMoscowDateTime(row.createdAt)}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#8C8C8C]">
                    {row.sessionId.startsWith("invite:")
                      ? "—"
                      : `${row.sessionId.slice(0, 8)}…`}
                  </td>
                  <td className="px-3 py-2">
                    {row.kind === "invite_used_empty" ? (
                      <span className="text-[12px] text-[#8C8C8C]">нет JSON</span>
                    ) : (
                      <Button
                        type="button"
                        className={adminSecondaryMutedButtonClass}
                        onClick={() => void downloadAnswers(row)}
                      >
                        JSON
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {items.length > 0 ? (
        <p className={adminPanelMutedTextClass}>
          Найдено: {String(items.length)} (сессий без отчёта: {String(withAnswers)}, кодов без
          answers: {String(emptyInvites)}). Если есть код и answers — в «Приглашениях» можно
          «Завершить прохождение».
        </p>
      ) : null}
    </div>
  );
}
