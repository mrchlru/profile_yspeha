"use client";

import { useEffect } from "react";

import { applyAccessValidateOkBody } from "@/lib/access/applyAccessValidateOkBody";
import { screeningClientLog } from "@/lib/logging/screeningClientLog";

type UseSyncAccessInviteFromValidateOptions = {
  accessReady: boolean;
  validatedAccessCode: string | null;
  /** Вызывается только при 404/410 (код точно недействителен). */
  onInvalid?: () => void;
};

/**
 * Подтягивает с сервера актуальные флаги приглашения (в т.ч. отключение камеры).
 * Нужен при возврате по сохранённому коду — localStorage может устареть.
 * На 5xx/429/сети прогресс не сбрасываем.
 */
export function useSyncAccessInviteFromValidate(
  options: UseSyncAccessInviteFromValidateOptions
): void {
  const { accessReady, validatedAccessCode, onInvalid } = options;

  useEffect(() => {
    if (!accessReady || !validatedAccessCode) {
      return;
    }
    let cancelled = false;
    void (async () => {
      let res: Response;
      try {
        res = await fetch("/api/access/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: validatedAccessCode }),
        });
      } catch {
        screeningClientLog("access_validate_sync_network_error", {});
        return;
      }

      let body: {
        avProctorDisabled?: boolean;
        devMode?: boolean;
        candidateFirstName?: string;
        candidateLastName?: string;
        error?: string;
      } = {};
      try {
        body = (await res.json()) as typeof body;
      } catch {
        screeningClientLog("access_validate_sync_bad_json", {
          status: String(res.status),
        });
        return;
      }

      if (cancelled) {
        return;
      }
      if (res.ok) {
        applyAccessValidateOkBody(body);
        return;
      }
      if (res.status === 404 || res.status === 410) {
        onInvalid?.();
        return;
      }
      screeningClientLog("access_validate_sync_transient_error", {
        status: String(res.status),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [accessReady, validatedAccessCode, onInvalid]);
}
