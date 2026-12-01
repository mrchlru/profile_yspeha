"use client";

import React, { useState } from "react";

import { Button } from "@/components/Button";

export type ExportFolderAnswersJsonButtonProps = {
  folderKey: string;
  className?: string;
};

/**
 * Скачивание JSON с ответами по папке (только для главного администратора).
 */
export function ExportFolderAnswersJsonButton({
  folderKey,
  className,
}: ExportFolderAnswersJsonButtonProps): React.ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ folderKey });
      const res = await fetch(`/api/admin/answers/export/folder?${params.toString()}`, {
        cache: "no-store",
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "Не удалось выгрузить JSON.");
        return;
      }

      const blob = await res.blob();
      const fileName =
        _fileNameFromDisposition(res.headers.get("Content-Disposition")) ?? "otvety.json";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Сеть недоступна. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <Button type="button" variant="secondary" onClick={handleDownload} disabled={busy}>
        {busy ? "Формирование…" : "JSON ответов"}
      </Button>
      {error ? <p className="mt-2 text-[13px] text-[var(--admin-danger)]">{error}</p> : null}
    </div>
  );
}

function _fileNameFromDisposition(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1]);
    } catch {
      return utfMatch[1];
    }
  }
  const plainMatch = /filename="([^"]+)"/i.exec(header);
  return plainMatch?.[1] ?? null;
}