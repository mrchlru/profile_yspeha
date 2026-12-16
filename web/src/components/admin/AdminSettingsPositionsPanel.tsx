"use client";

import React, { useCallback, useEffect, useState } from "react";

import {
  adminInputClass,
  adminPanelCardClass,
  adminPanelMutedTextClass,
  adminPrimaryButtonClass,
  adminSecondaryMutedButtonClass,
} from "@/lib/admin/adminPanelTheme";
import { formatAdminDateTimeShort } from "@/lib/datetime/adminDateFormat";

type PositionListItem = {
  id: string;
  slug: string;
  title: string;
  archived: boolean;
  currentVersion: number | null;
  currentStatus: "draft" | "published" | null;
  publishedAt: string | null;
  inviteLinksCount: number;
  updatedAt: string;
};

/**
 * Управление должностями и профилями (ТЗ этап 2).
 */
export function AdminSettingsPositionsPanel(): React.ReactElement {
  const [items, setItems] = useState<PositionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<string | null>(null);

  const loadList = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/position-profiles", { cache: "no-store" });
      const body = (await res.json()) as { items?: PositionListItem[]; error?: string };
      if (res.ok && body.items) {
        setItems(body.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function createPosition(generateDraft: boolean): Promise<void> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("title", title.trim());
      if (sourceText.trim()) {
        form.set("sourceText", sourceText.trim());
      }
      if (file) {
        form.set("file", file);
      }
      const res = await fetch(
        `/api/admin/position-profiles?generateDraft=${generateDraft ? "1" : "0"}`,
        { method: "POST", body: form }
      );
      const body = (await res.json()) as {
        detail?: { profile: { id: string } };
        draftError?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(body.error ?? "Не удалось создать должность");
        return;
      }
      setMessage(
        body.draftError
          ? `Должность создана, черновик ИИ не собран: ${body.draftError}`
          : generateDraft
            ? "Должность создана, черновик сгенерирован"
            : "Должность создана"
      );
      setTitle("");
      setSourceText("");
      setFile(null);
      await loadList();
      if (body.detail?.profile.id) {
        setSelectedId(body.detail.profile.id);
      }
    } catch {
      setError("Сеть недоступна");
    } finally {
      setBusy(false);
    }
  }

  async function loadDetail(profileId: string): Promise<void> {
    setSelectedId(profileId);
    setSelectedGoal(null);
    const res = await fetch(`/api/admin/position-profiles/${profileId}`, { cache: "no-store" });
    const body = (await res.json()) as {
      detail?: { profileJson?: { goal?: string }; profile?: { currentStatus?: string } };
    };
    if (res.ok && body.detail?.profileJson?.goal) {
      setSelectedGoal(body.detail.profileJson.goal);
    }
  }

  async function regenerateDraft(profileId: string): Promise<void> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/position-profiles/${profileId}/generate-draft`, {
        method: "POST",
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? "ИИ не ответил");
        return;
      }
      setMessage("Черновик пересобран");
      await loadDetail(profileId);
      await loadList();
    } finally {
      setBusy(false);
    }
  }

  async function publish(profileId: string): Promise<void> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/position-profiles/${profileId}/publish`, {
        method: "POST",
      });
      const body = (await res.json()) as { error?: string; issues?: string[] };
      if (!res.ok) {
        setError(
          body.issues?.length
            ? body.issues.join("; ")
            : (body.error ?? "Не удалось опубликовать")
        );
        return;
      }
      setMessage("Профиль опубликован");
      await loadList();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className={`space-y-4 px-5 py-5 ${adminPanelCardClass}`}>
        <h3 className="text-[18px] font-bold text-[var(--admin-text)]">Добавить должность</h3>
        <label className="block space-y-1">
          <span className={adminPanelMutedTextClass}>Название</span>
          <input
            className={adminInputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Управляющий"
          />
        </label>
        <label className="block space-y-1">
          <span className={adminPanelMutedTextClass}>Текст ДИ (или файл ниже)</span>
          <textarea
            className={`${adminInputClass} min-h-[120px]`}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Вставьте текст должностной инструкции…"
          />
        </label>
        <label className="block space-y-1">
          <span className={adminPanelMutedTextClass}>Файл .doc / .docx / .pdf / .txt (до 10 МБ)</span>
          <input
            type="file"
            accept=".doc,.docx,.pdf,.txt,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy || !title.trim()}
            className={adminPrimaryButtonClass}
            onClick={() => void createPosition(true)}
          >
            Создать и собрать ИИ
          </button>
          <button
            type="button"
            disabled={busy || !title.trim()}
            className={adminSecondaryMutedButtonClass}
            onClick={() => void createPosition(false)}
          >
            Только сохранить текст
          </button>
        </div>
      </section>

      {error ? (
        <p className="text-sm font-medium text-red-700/90" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className={`text-sm ${adminPanelMutedTextClass}`}>{message}</p> : null}

      <section className={`space-y-3 px-5 py-5 ${adminPanelCardClass}`}>
        <h3 className="text-[18px] font-bold text-[var(--admin-text)]">Список должностей</h3>
        {loading ? (
          <p className={adminPanelMutedTextClass}>Загрузка…</p>
        ) : items.length === 0 ? (
          <p className={adminPanelMutedTextClass}>Пока нет должностей.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--admin-border)] px-3 py-2"
              >
                <button
                  type="button"
                  className="text-left font-medium text-[var(--admin-text)]"
                  onClick={() => void loadDetail(item.id)}
                >
                  {item.title}
                  <span className={`ml-2 text-[13px] font-normal ${adminPanelMutedTextClass}`}>
                    v{item.currentVersion ?? "—"} · {item.currentStatus ?? "—"}
                  </span>
                </button>
                <span className={`text-[12px] ${adminPanelMutedTextClass}`}>
                  {formatAdminDateTimeShort(item.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selectedId ? (
        <section className={`space-y-3 px-5 py-5 ${adminPanelCardClass}`}>
          <h3 className="text-[18px] font-bold text-[var(--admin-text)]">Выбранная должность</h3>
          {selectedGoal ? (
            <p className={`text-[14px] ${adminPanelMutedTextClass}`}>Цель: {selectedGoal}</p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              className={adminSecondaryMutedButtonClass}
              onClick={() => void regenerateDraft(selectedId)}
            >
              Пересобрать ИИ
            </button>
            <button
              type="button"
              disabled={busy}
              className={adminPrimaryButtonClass}
              onClick={() => void publish(selectedId)}
            >
              Опубликовать
            </button>
          </div>
          <p className={`text-[12px] ${adminPanelMutedTextClass}`}>
            Полный редактор требований — в следующей итерации; сейчас правки через API PATCH.
          </p>
        </section>
      ) : null}
    </div>
  );
}