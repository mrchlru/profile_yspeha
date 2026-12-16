"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { CreateInviteSuccessCard } from "@/components/admin/CreateInviteSuccessCard";
import { AdminListSwitchRow } from "@/components/admin/ui/AdminUi";
import {
  EmployeeInviteSelector,
  EMPTY_EMPLOYEE_INVITE,
  isEmployeeInviteSelectionReady,
  type EmployeeInviteSelection,
} from "@/components/admin/EmployeeInviteSelector";
import {
  InterviewFolderSelector,
  EMPTY_INTERVIEW_FOLDER_SELECTION,
  isInterviewFolderSelectionReady,
  type InterviewFolderSelection,
} from "@/components/admin/InterviewFolderSelector";
import { ADMIN_TEST_CATALOG_ID_SCREENING, ADMIN_TEST_CATALOG } from "@/lib/admin/adminTestCatalog";
import {
  adminFieldLabelClass,
  adminInputClass,
  adminPanelCardClass,
  adminPanelMutedTextClass,
  adminPanelSectionTitleClass,
  adminPrimaryButtonLargeClass,
  adminSectionHeadingClass,
} from "@/lib/admin/adminPanelTheme";
import { CANDIDATE_POSITION_LEVEL_OPTIONS } from "@/lib/admin/candidatePositionLevels";
import type { CandidateLookupMatch } from "@/lib/admin/candidateFolderTypes";
import { buildInviteCopyMessage, inviteEntryUrl } from "@/lib/access/inviteMessage";
import { formatInviteValidThroughRu } from "@/lib/access/inviteValidity";
import { ADMIN_ROLE_ADMIN } from "@/lib/admin/adminRoles";
import { isProctorTestKind } from "@/lib/access/testKinds";
import { testKindSupportsPositionProfile } from "@/lib/positionProfiles/testKindSupportsPositionProfile";
import { useAdminSession } from "@/hooks/useAdminSession";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  CustomSurveyAssignModeSwitch,
  CustomSurveyAssignPanel,
} from "@/components/admin/surveys/CustomSurveyAssignPanel";

const CREATABLE_TEST_CATALOG = ADMIN_TEST_CATALOG.filter((item) => item.available);
type ScreeningCandidateForm = {
  lastName: string;
  firstName: string;
  middleName: string;
  birthDate: string;
  positionLevel: string;
};

const EMPTY_CANDIDATE: ScreeningCandidateForm = {
  lastName: "",
  firstName: "",
  middleName: "",
  birthDate: "",
  positionLevel: "",
};

/**
 * Раздел «А) Создать тестирование»: выпуск приглашений и карточки тестов.
 */
export function CreateTestPanel(): React.ReactElement {
  const searchParams = useSearchParams();
  const surveyIdFromQuery = searchParams.get("surveyId");
  const [assignKind, setAssignKind] = useState<"builtin" | "custom">(
    surveyIdFromQuery ? "custom" : "builtin"
  );
  const { session } = useAdminSession();
  const isFullAdmin = session.status === "authenticated" && session.role === ADMIN_ROLE_ADMIN;
  const isPanelUser = session.status === "authenticated";
  const [origin, setOrigin] = useState("");
  const [selectedId, setSelectedId] = useState(
    CREATABLE_TEST_CATALOG[0]?.id ?? ADMIN_TEST_CATALOG_ID_SCREENING
  );
  const [candidate, setCandidate] = useState<ScreeningCandidateForm>(EMPTY_CANDIDATE);
  const [employeeInvite, setEmployeeInvite] =
    useState<EmployeeInviteSelection>(EMPTY_EMPLOYEE_INVITE);
  const [interviewFolder, setInterviewFolder] = useState<InterviewFolderSelection>(
    EMPTY_INTERVIEW_FOLDER_SELECTION
  );
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [issuedExpiresAt, setIssuedExpiresAt] = useState<Date | null>(null);
  const [issuedFolderName, setIssuedFolderName] = useState<string | null>(null);
  const [issuedInterviewFolderName, setIssuedInterviewFolderName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [duplicateMatch, setDuplicateMatch] = useState<CandidateLookupMatch | null>(null);
  const [devModeInvite, setDevModeInvite] = useState(false);
  const [avProctorDisabledInvite, setAvProctorDisabledInvite] = useState(false);
  const [positionProfileId, setPositionProfileId] = useState("");
  const [positionOptions, setPositionOptions] = useState<
    ReadonlyArray<{ id: string; title: string; version: number }>
  >([]);
  const [issuedDevMode, setIssuedDevMode] = useState(false);
  const debouncedCandidate = useDebouncedValue(candidate, 400);

  const selected = ADMIN_TEST_CATALOG.find((item) => item.id === selectedId) ?? null;
  const isScreening = selectedId === ADMIN_TEST_CATALOG_ID_SCREENING;
  const supportsEmployeePick = Boolean(selected?.supportsEmployeePick);
  const inviteUsesProctor =
    selected?.inviteTestKind !== undefined && isProctorTestKind(selected.inviteTestKind);
  const supportsPositionProfile =
    selected?.inviteTestKind !== undefined &&
    testKindSupportsPositionProfile(selected.inviteTestKind);

  const screeningReady =
    candidate.lastName.trim().length > 0 &&
    candidate.firstName.trim().length > 0 &&
    candidate.birthDate.length > 0 &&
    candidate.positionLevel.length > 0 &&
    isInterviewFolderSelectionReady(interviewFolder);

  const employeePickReady = isEmployeeInviteSelectionReady(employeeInvite);

  const canCreate =
    Boolean(selected?.available && selected.inviteTestKind) &&
    (isScreening
      ? screeningReady
      : supportsEmployeePick
        ? employeePickReady
        : true);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    setCandidate(EMPTY_CANDIDATE);
    setEmployeeInvite(EMPTY_EMPLOYEE_INVITE);
    setInterviewFolder(EMPTY_INTERVIEW_FOLDER_SELECTION);
    setDevModeInvite(false);
    setAvProctorDisabledInvite(false);
    setPositionProfileId("");
  }, [selectedId]);

  useEffect(() => {
    if (!supportsPositionProfile) {
      setPositionOptions([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/position-profiles/published-options", {
          cache: "no-store",
        });
        const body = (await res.json()) as {
          items?: ReadonlyArray<{ id: string; title: string; version: number }>;
        };
        if (!cancelled && res.ok && body.items) {
          setPositionOptions(body.items);
        }
      } catch {
        if (!cancelled) {
          setPositionOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supportsPositionProfile]);

  useEffect(() => {
    setIssuedCode(null);
    setIssuedExpiresAt(null);
    setIssuedFolderName(null);
    setIssuedInterviewFolderName(null);
    setIssuedDevMode(false);
    setCopied(false);
    setError(null);
  }, [
    candidate,
    employeeInvite,
    interviewFolder,
    selectedId,
    devModeInvite,
    avProctorDisabledInvite,
    positionProfileId,
  ]);

  useEffect(() => {
    if (!isScreening) {
      setDuplicateMatch(null);
      return;
    }

    const lastName = debouncedCandidate.lastName.trim();
    const firstName = debouncedCandidate.firstName.trim();
    const birthDate = debouncedCandidate.birthDate;
    if (!lastName || !firstName || birthDate.length < 10) {
      setDuplicateMatch(null);
      return;
    }

    async function lookup(): Promise<void> {
      try {
        const params = new URLSearchParams({
          lastName,
          firstName,
          birthDate,
        });
        if (debouncedCandidate.middleName.trim()) {
          params.set("middleName", debouncedCandidate.middleName.trim());
        }
        const res = await fetch(`/api/admin/candidate-folders?${params.toString()}`, {
          cache: "no-store",
        });
        const body = (await res.json()) as { match?: CandidateLookupMatch | null };
        if (res.ok) {
          setDuplicateMatch(body.match ?? null);
        }
      } catch {
        setDuplicateMatch(null);
      }
    }

    void lookup();
  }, [debouncedCandidate, isScreening]);

  const serviceLink = useMemo(() => {
    const base = origin || "https://example.com";
    if (issuedCode) {
      return inviteEntryUrl(base, issuedCode);
    }
    return inviteEntryUrl(base, "");
  }, [origin, issuedCode]);

  const message = useMemo(() => {
    if (!issuedCode || !origin || !issuedExpiresAt) {
      return "";
    }
    return buildInviteCopyMessage({
      serviceUrl: serviceLink,
      code: issuedCode,
      validThrough: formatInviteValidThroughRu(issuedExpiresAt),
    });
  }, [issuedCode, issuedExpiresAt, origin, serviceLink]);

  function updateCandidate<K extends keyof ScreeningCandidateForm>(
    field: K,
    value: ScreeningCandidateForm[K]
  ): void {
    setCandidate((prev) => ({ ...prev, [field]: value }));
  }

  function buildInviteRequestBody(): Record<string, unknown> | null {
    if (!selected?.inviteTestKind) {
      return null;
    }

    if (isScreening) {
      const body: Record<string, unknown> = {
        testKind: selected.inviteTestKind,
        candidate: {
          lastName: candidate.lastName.trim(),
          firstName: candidate.firstName.trim(),
          middleName: candidate.middleName.trim() || undefined,
          birthDate: candidate.birthDate,
          positionLevel: candidate.positionLevel,
        },
      };

      if (interviewFolder.mode === "existing" && interviewFolder.existingFolderKey) {
        body.existingInterviewFolderKey = interviewFolder.existingFolderKey;
      } else {
        (body.candidate as Record<string, unknown>).positionTitle =
          interviewFolder.positionTitle.trim();
      }

      if (devModeInvite) {
        body.devMode = true;
      }
      if (inviteUsesProctor) {
        body.avProctorDisabled = avProctorDisabledInvite;
      }
      if (positionProfileId) {
        body.positionProfileId = positionProfileId;
      }

      return body;
    }

    if (supportsEmployeePick) {
      if (employeeInvite.mode === "existing" && employeeInvite.existingFolderKey) {
        return {
          testKind: selected.inviteTestKind,
          existingFolderKey: employeeInvite.existingFolderKey,
          ...(employeeInvite.needsPositionLevel
            ? { positionLevelOverride: employeeInvite.candidate.positionLevel }
            : {}),
          ...(devModeInvite ? { devMode: true } : {}),
          ...(inviteUsesProctor ? { avProctorDisabled: avProctorDisabledInvite } : {}),
          ...(positionProfileId ? { positionProfileId } : {}),
        };
      }

      return {
        testKind: selected.inviteTestKind,
        candidate: {
          lastName: employeeInvite.candidate.lastName.trim(),
          firstName: employeeInvite.candidate.firstName.trim(),
          birthDate: employeeInvite.candidate.birthDate,
          positionLevel: employeeInvite.candidate.positionLevel,
        },
        ...(devModeInvite ? { devMode: true } : {}),
        ...(inviteUsesProctor ? { avProctorDisabled: avProctorDisabledInvite } : {}),
        ...(positionProfileId ? { positionProfileId } : {}),
      };
    }

    return {
      testKind: selected.inviteTestKind,
      ...(devModeInvite ? { devMode: true } : {}),
      ...(inviteUsesProctor ? { avProctorDisabled: avProctorDisabledInvite } : {}),
      ...(positionProfileId ? { positionProfileId } : {}),
    };
  }

  async function createInvite(): Promise<void> {
    if (!canCreate) {
      return;
    }

    const body = buildInviteRequestBody();
    if (!body) {
      return;
    }

    setError(null);
    setCopied(false);
    setIssuedCode(null);
    setIssuedExpiresAt(null);
    setIssuedFolderName(null);
    setIssuedInterviewFolderName(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/access-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const responseBody = (await res.json()) as {
        code?: string;
        expiresAt?: string;
        folderDisplayName?: string;
        interviewFolderDisplayName?: string;
        error?: string;
      };
      if (!res.ok || !responseBody.code || !responseBody.expiresAt) {
        setError(responseBody.error ?? "Не удалось создать приглашение.");
        return;
      }
      setIssuedCode(responseBody.code);
      setIssuedExpiresAt(new Date(responseBody.expiresAt));
      setIssuedDevMode(devModeInvite);
      setIssuedFolderName(responseBody.folderDisplayName ?? null);
      setIssuedInterviewFolderName(responseBody.interviewFolderDisplayName ?? null);
    } catch {
      setError("Сеть недоступна. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  async function copyMessage(): Promise<void> {
    if (!message) {
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Не удалось скопировать в буфер обмена.");
    }
  }

  async function copyServiceLink(): Promise<void> {
    if (!serviceLink) {
      return;
    }
    try {
      await navigator.clipboard.writeText(serviceLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Не удалось скопировать ссылку.");
    }
  }

  function resetInviteSuccess(): void {
    setIssuedCode(null);
    setIssuedExpiresAt(null);
    setIssuedFolderName(null);
    setIssuedInterviewFolderName(null);
    setIssuedDevMode(false);
    setCopied(false);
  }

  const invitePersonLabel = isScreening
    ? [candidate.lastName, candidate.firstName].filter(Boolean).join(" ").trim() || "Новый кандидат"
    : employeeInvite.mode === "existing"
      ? employeeInvite.selectedDisplayName ?? "Сотрудник из архива"
      : [employeeInvite.candidate.lastName, employeeInvite.candidate.firstName]
          .filter(Boolean)
          .join(" ")
          .trim() || "Новый сотрудник";

  return (
    <div className="mx-auto max-w-[920px] space-y-6">
      <CustomSurveyAssignModeSwitch mode={assignKind} onChange={setAssignKind} />
      {assignKind === "custom" ? (
        <CustomSurveyAssignPanel initialSurveyId={surveyIdFromQuery} />
      ) : null}
      {assignKind === "builtin" && issuedCode && issuedExpiresAt && selected ? (
        <CreateInviteSuccessCard
          testTitle={selected.title}
          personLabel={invitePersonLabel}
          code={issuedCode}
          validThroughLabel={formatInviteValidThroughRu(issuedExpiresAt)}
          devMode={issuedDevMode}
          copyBusyLabel={copied ? "Скопировано" : "Скопировать приглашение"}
          onCopyInvite={() => void copyMessage()}
          onCopyLink={() => void copyServiceLink()}
          onCreateAnother={resetInviteSuccess}
          archiveFolderName={issuedFolderName}
          interviewFolderName={issuedInterviewFolderName}
        />
      ) : null}
      {assignKind === "builtin" ? (
      <>
      <div className="grid gap-4 lg:grid-cols-2">
        {CREATABLE_TEST_CATALOG.map((item) => {
          const selectedCard = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`${adminPanelCardClass} px-5 py-5 text-left transition ${
                selectedCard
                  ? "bg-[#F1F8F6] ring-2 ring-[#007A68]"
                  : "hover:bg-[var(--admin-surface-muted)]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className={adminPanelSectionTitleClass}>{item.title}</h2>
                {selectedCard ? (
                  <span className="text-[22px] font-bold text-[var(--admin-ok)]" aria-hidden>
                    ✓
                  </span>
                ) : null}
              </div>
              <p className={`mt-2 truncate ${adminPanelMutedTextClass}`}>{item.description}</p>
            </button>
          );
        })}
      </div>

      {selected?.available ? (
        <div className={`space-y-6 px-6 py-6 ${adminPanelCardClass}`}>
          <section className="space-y-2">
            <h3 className={adminSectionHeadingClass}>Тест</h3>
            <p className="text-[16px] font-semibold text-[var(--admin-text)]">{selected.title}</p>
          </section>

          <section className="space-y-4">
            <h3 className={adminSectionHeadingClass}>Кому</h3>
          {isScreening ? (
            <>
              <InterviewFolderSelector value={interviewFolder} onChange={setInterviewFolder} />
              {duplicateMatch ? (
                <div className="rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-4">
                  <p className="text-[14px] font-extrabold text-amber-950">
                    Кандидат уже есть в системе
                  </p>
                  <p className="mt-2 text-[14px] leading-relaxed text-amber-900">
                    {duplicateMatch.reasonLabel}
                  </p>
                  <p className="mt-2 text-[13px] text-amber-800">
                    Новое приглашение будет привязано к существующей папке «
                    {duplicateMatch.displayName}» без задвоения.
                  </p>
                </div>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="candidate-last-name" className={`block ${adminFieldLabelClass}`}>
                  Фамилия
                </label>
                <input
                  id="candidate-last-name"
                  type="text"
                  value={candidate.lastName}
                  onChange={(event) => updateCandidate("lastName", event.target.value)}
                  className={`${adminInputClass} h-12 text-[16px]`}
                  autoComplete="family-name"
                />
              </div>
              <div>
                <label htmlFor="candidate-first-name" className={`block ${adminFieldLabelClass}`}>
                  Имя
                </label>
                <input
                  id="candidate-first-name"
                  type="text"
                  value={candidate.firstName}
                  onChange={(event) => updateCandidate("firstName", event.target.value)}
                  className={`${adminInputClass} h-12 text-[16px]`}
                  autoComplete="given-name"
                />
              </div>
              <div>
                <label htmlFor="candidate-middle-name" className={`block ${adminFieldLabelClass}`}>
                  Отчество
                </label>
                <input
                  id="candidate-middle-name"
                  type="text"
                  value={candidate.middleName}
                  onChange={(event) => updateCandidate("middleName", event.target.value)}
                  className={`${adminInputClass} h-12 text-[16px]`}
                  autoComplete="additional-name"
                />
              </div>
              <div>
                <label htmlFor="candidate-birth-date" className={`block ${adminFieldLabelClass}`}>
                  Дата рождения
                </label>
                <input
                  id="candidate-birth-date"
                  type="date"
                  value={candidate.birthDate}
                  onChange={(event) => updateCandidate("birthDate", event.target.value)}
                  className={`${adminInputClass} h-12 text-[16px]`}
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="candidate-position-level" className={`block ${adminFieldLabelClass}`}>
                  Уровень должности
                </label>
                <select
                  id="candidate-position-level"
                  value={candidate.positionLevel}
                  onChange={(event) => updateCandidate("positionLevel", event.target.value)}
                  className={`${adminInputClass} h-12 text-[16px]`}
                >
                  <option value="">Выберите уровень</option>
                  {CANDIDATE_POSITION_LEVEL_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              </div>
            </>
          ) : null}

          {supportsEmployeePick ? (
            <EmployeeInviteSelector value={employeeInvite} onChange={setEmployeeInvite} />
          ) : null}
          </section>

          {supportsPositionProfile ? (
            <section className="space-y-2">
              <h3 className={adminSectionHeadingClass}>Должность</h3>
              <p className={`text-[13px] ${adminPanelMutedTextClass}`}>
                Профиль для заключения о соответствии после прохождения. Кандидат должность не видит.
              </p>
              <select
                className={`${adminInputClass} h-12 text-[16px]`}
                value={positionProfileId}
                onChange={(event) => setPositionProfileId(event.target.value)}
              >
                <option value="">Без должности</option>
                {positionOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title} (v{String(option.version)})
                  </option>
                ))}
              </select>
              {positionOptions.length === 0 ? (
                <p className={`text-[13px] ${adminPanelMutedTextClass}`}>
                  Нет опубликованных должностей — создайте в настройках → «Должности».
                </p>
              ) : null}
            </section>
          ) : null}

          {(isPanelUser && inviteUsesProctor) || isFullAdmin ? (
            <section className="space-y-3">
              <h3 className={adminSectionHeadingClass}>Параметры</h3>
              <div className={`overflow-hidden rounded-xl bg-[var(--admin-field)] ${adminPanelCardClass} !shadow-none ring-1 ring-[var(--admin-hairline)]`}>
                {isPanelUser && inviteUsesProctor ? (
                  <AdminListSwitchRow
                    title="Прокторинг"
                    subtitle="Камера и микрофон"
                    checked={!avProctorDisabledInvite}
                    onChange={(enabled) => setAvProctorDisabledInvite(!enabled)}
                  />
                ) : null}
                {isFullAdmin ? (
                  <AdminListSwitchRow
                    title="DEV-режим"
                    subtitle="Только администратор"
                    checked={devModeInvite}
                    onChange={setDevModeInvite}
                  />
                ) : null}
              </div>
            </section>
          ) : null}

          {error ? (
            <p className="text-sm font-medium text-red-700/90" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-4 border-t border-[var(--admin-hairline)] pt-5">
            <p className="text-[14px] text-[var(--admin-text-3)]">Код действует 3 суток</p>
            <button
              type="button"
              onClick={() => void createInvite()}
              disabled={busy || !canCreate}
              className={adminPrimaryButtonLargeClass}
            >
              {busy ? "Создание…" : "Создать приглашение"}
            </button>
          </div>
        </div>
      ) : (
        <div className={`px-6 py-6 ${adminPanelCardClass}`}>
          <p className={adminPanelMutedTextClass}>
            Тип теста «{selected?.title ?? ""}» будет доступен после сборки методики.
          </p>
        </div>
      )}
      </>
      ) : null}
    </div>
  );
}
