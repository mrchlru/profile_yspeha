"use client";

import React, { useEffect, useMemo, useState } from "react";

import {
  adminInputClass,
  adminPanelMutedTextClass,
  adminPrimaryButtonClass,
  adminSecondaryMutedButtonClass,
} from "@/lib/admin/adminPanelTheme";
import type {
  PositionDutyGroup,
  PositionProfileFormBlock,
  PositionProfileV2,
  PositionRequirementV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";
import { POSITION_EVIDENCE_DICTIONARY } from "@/lib/positionProfiles/positionEvidenceDictionary";
import { ensureBaseStopFactors } from "@/lib/positionProfiles/positionProfileDefaults";
import { validatePositionProfileForPublish } from "@/lib/positionProfiles/validatePositionProfileV2";

type PositionProfileDetailResponse = {
  detail?: {
    profile: { currentStatus: "draft" | "published"; title: string };
    profileJson: PositionProfileV2;
    sourceText: string;
  };
  error?: string;
};

export type AdminPositionProfileDraftEditorProps = {
  profileId: string;
  onSaved?: () => void;
};

/**
 * Редактор черновика профиля должности (ТЗ этап 2.4).
 */
export function AdminPositionProfileDraftEditor({
  profileId,
  onSaved,
}: AdminPositionProfileDraftEditorProps): React.ReactElement {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [draft, setDraft] = useState<PositionProfileV2 | null>(null);
  const [sourceText, setSourceText] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load(): Promise<void> {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/admin/position-profiles/${profileId}`, {
          cache: "no-store",
        });
        const body = (await res.json()) as PositionProfileDetailResponse;
        if (cancelled) {
          return;
        }
        if (!res.ok || !body.detail) {
          setError(body.error ?? "Не удалось загрузить профиль");
          setDraft(null);
          return;
        }
        setReadOnly(body.detail.profile.currentStatus !== "draft");
        setSourceText(body.detail.sourceText ?? "");
        setDraft(ensureBaseStopFactors(structuredClone(body.detail.profileJson)));
      } catch {
        if (!cancelled) {
          setError("Сеть недоступна");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const validationIssues = useMemo(() => {
    if (!draft) {
      return [];
    }
    return validatePositionProfileForPublish(draft);
  }, [draft]);

  const totalWeight = useMemo(() => {
    if (!draft) {
      return 0;
    }
    return draft.requirements.reduce((sum, r) => sum + r.weight, 0);
  }, [draft]);

  async function saveDraft(): Promise<void> {
    if (!draft || readOnly) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const profileJson = ensureBaseStopFactors(draft);
      const res = await fetch(`/api/admin/position-profiles/${profileId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileJson }),
      });
      const body = (await res.json()) as PositionProfileDetailResponse;
      if (!res.ok) {
        setError(body.error ?? "Не удалось сохранить");
        return;
      }
      if (body.detail?.profileJson) {
        setDraft(ensureBaseStopFactors(structuredClone(body.detail.profileJson)));
      }
      setMessage("Черновик сохранён");
      onSaved?.();
    } catch {
      setError("Сеть недоступна");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className={adminPanelMutedTextClass}>Загрузка профиля…</p>;
  }
  if (!draft) {
    return (
      <p className="text-sm font-medium text-red-700/90" role="alert">
        {error ?? "Профиль не найден"}
      </p>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-2 lg:sticky lg:top-4 lg:self-start">
        <h4 className="text-[15px] font-semibold text-[var(--admin-text)]">Текст должностной инструкции</h4>
        <div
          className={`max-h-[min(70vh,640px)] overflow-y-auto rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)]/40 px-3 py-3 text-[13px] leading-relaxed text-[var(--admin-text)] whitespace-pre-wrap`}
        >
          {sourceText || "—"}
        </div>
      </section>
      <div className="space-y-5">
      {readOnly ? (
        <p className={`text-sm ${adminPanelMutedTextClass}`}>
          Опубликованный профиль не редактируется. Создайте новую версию позже; сейчас только просмотр.
        </p>
      ) : null}

      {error ? (
        <p className="text-sm font-medium text-red-700/90" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className={`text-sm ${adminPanelMutedTextClass}`}>{message}</p> : null}

      <label className="block space-y-1">
        <span className={adminPanelMutedTextClass}>Цель должности</span>
        <textarea
          className={`${adminInputClass} min-h-[88px]`}
          disabled={readOnly || busy}
          value={draft.goal}
          onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
        />
      </label>

      <FormBlockEditor
        form={draft.form ?? {}}
        disabled={readOnly || busy}
        onChange={(form) => setDraft({ ...draft, form })}
      />

      <DutyGroupsEditor
        groups={draft.duty_groups}
        disabled={readOnly || busy}
        onChange={(duty_groups) => setDraft({ ...draft, duty_groups })}
      />

      <RequirementsEditor
        requirements={draft.requirements}
        dutyGroups={draft.duty_groups}
        disabled={readOnly || busy}
        totalWeight={totalWeight}
        onChange={(requirements) => setDraft({ ...draft, requirements })}
      />

      <MotivationEditor
        motivation={draft.motivation_fit ?? { preferred: [], acceptable: [], undesired: [] }}
        disabled={readOnly || busy}
        onChange={(motivation_fit) => setDraft({ ...draft, motivation_fit })}
      />

      <section className="space-y-2">
        <h4 className="text-[15px] font-semibold text-[var(--admin-text)]">Стоп-факторы (системные)</h4>
        <ul className={`list-disc space-y-1 pl-5 text-[13px] ${adminPanelMutedTextClass}`}>
          {draft.stop_factors.map((stop) => (
            <li key={stop.id}>
              {stop.label} — {stop.evidence} {stop.op} {String(stop.value)}
            </li>
          ))}
        </ul>
      </section>

      {validationIssues.length > 0 ? (
        <div
          className="rounded-xl border border-amber-600/30 bg-amber-500/5 px-3 py-2 text-[13px] text-amber-950/90"
          role="status"
        >
          <p className="font-medium">Перед публикацией исправьте:</p>
          <ul className="mt-1 list-disc pl-4">
            {validationIssues.map((issue) => (
              <li key={`${issue.path}:${issue.message}`}>
                {issue.path}: {issue.message}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={`text-[13px] ${adminPanelMutedTextClass}`}>
          Проверка публикации пройдена (сумма весов {String(totalWeight)}).
        </p>
      )}

      {!readOnly ? (
        <button
          type="button"
          disabled={busy}
          className={adminPrimaryButtonClass}
          onClick={() => void saveDraft()}
        >
          Сохранить черновик
        </button>
      ) : null}
      </div>
    </div>
  );
}

const FORM_FIELD_LABELS: ReadonlyArray<{
  key: keyof PositionProfileFormBlock;
  label: string;
  multiline?: boolean;
}> = [
  { key: "age", label: "Возраст" },
  { key: "sex", label: "Пол" },
  { key: "marital_status", label: "Семейное положение" },
  { key: "education", label: "Образование", multiline: true },
  { key: "experience", label: "Опыт работы", multiline: true },
  { key: "subsystem", label: "Подсистема" },
  { key: "manager", label: "Руководитель (ФИО, должность)" },
  { key: "subordinates", label: "Подчинённые" },
  { key: "interactions", label: "Взаимодействие с другими подразделениями", multiline: true },
  { key: "work_character", label: "Характер труда" },
  { key: "competencies", label: "Ключевые компетенции и цели", multiline: true },
  { key: "profsb_experience_note", label: "Пояснение: «Опыт» (Проф СБ)", multiline: true },
  { key: "profsb_environment_note", label: "Пояснение: «Окружение» (Проф СБ)", multiline: true },
  { key: "profsb_education_note", label: "Пояснение: «Образование» (Проф СБ)", multiline: true },
];

type FormBlockEditorProps = {
  form: PositionProfileFormBlock;
  disabled: boolean;
  onChange: (form: PositionProfileFormBlock) => void;
};

function FormBlockEditor({
  form,
  disabled,
  onChange,
}: FormBlockEditorProps): React.ReactElement {
  function patchField(key: keyof PositionProfileFormBlock, value: string): void {
    onChange({ ...form, [key]: value || undefined });
  }

  return (
    <section className="space-y-3">
      <h4 className="text-[15px] font-semibold text-[var(--admin-text)]">
        Поля бланка «Профиль должности»
      </h4>
      <p className={`text-[12px] ${adminPanelMutedTextClass}`}>
        Возраст, пол и семейное положение хранятся для бланка, в расчёт соответствия и в ИИ не
        передаются.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FORM_FIELD_LABELS.map(({ key, label, multiline }) => (
          <label
            key={key}
            className={`block space-y-1 ${multiline ? "sm:col-span-2" : ""}`}
          >
            <span className={`text-[12px] ${adminPanelMutedTextClass}`}>{label}</span>
            {multiline ? (
              <textarea
                className={`${adminInputClass} py-3 ${key === "competencies" ? "min-h-[260px]" : "min-h-[110px]"}`}
                disabled={disabled}
                value={form[key] ?? ""}
                onChange={(e) => patchField(key, e.target.value)}
              />
            ) : (
              <input
                className={adminInputClass}
                disabled={disabled}
                value={form[key] ?? ""}
                onChange={(e) => patchField(key, e.target.value)}
              />
            )}
          </label>
        ))}
      </div>
    </section>
  );
}

type DutyGroupsEditorProps = {
  groups: ReadonlyArray<PositionDutyGroup>;
  disabled: boolean;
  onChange: (groups: PositionDutyGroup[]) => void;
};

function DutyGroupsEditor({
  groups,
  disabled,
  onChange,
}: DutyGroupsEditorProps): React.ReactElement {
  function updateGroup(index: number, patch: Partial<PositionDutyGroup>): void {
    const next = groups.map((g, i) => (i === index ? { ...g, ...patch } : g));
    onChange([...next]);
  }

  function removeGroup(index: number): void {
    onChange(groups.filter((_, i) => i !== index));
  }

  function addGroup(): void {
    const id = `g_${String(groups.length + 1)}`;
    onChange([...groups, { id, title: "Новая группа", items: ["Обязанность"] }]);
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[15px] font-semibold text-[var(--admin-text)]">Группы обязанностей</h4>
        {!disabled ? (
          <button type="button" className={adminSecondaryMutedButtonClass} onClick={addGroup}>
            + Группа
          </button>
        ) : null}
      </div>
      {groups.length === 0 ? (
        <p className={adminPanelMutedTextClass}>Добавьте хотя бы одну группу.</p>
      ) : (
        <ul className="space-y-3">
          {groups.map((group, index) => (
            <li
              key={`${group.id}-${String(index)}`}
              className="space-y-2 rounded-xl border border-[var(--admin-border)] p-3"
            >
              <div className="flex flex-wrap gap-2">
                <label className="min-w-[120px] flex-1 space-y-1">
                  <span className={`text-[12px] ${adminPanelMutedTextClass}`}>ID группы</span>
                  <input
                    className={adminInputClass}
                    disabled={disabled}
                    value={group.id}
                    onChange={(e) => updateGroup(index, { id: e.target.value.trim() })}
                  />
                </label>
                <label className="min-w-[200px] flex-[2] space-y-1">
                  <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Заголовок</span>
                  <input
                    className={adminInputClass}
                    disabled={disabled}
                    value={group.title}
                    onChange={(e) => updateGroup(index, { title: e.target.value })}
                  />
                </label>
                {!disabled ? (
                  <button
                    type="button"
                    className={`self-end ${adminSecondaryMutedButtonClass}`}
                    onClick={() => removeGroup(index)}
                  >
                    Удалить
                  </button>
                ) : null}
              </div>
              <label className="block space-y-1">
                <span className={`text-[12px] ${adminPanelMutedTextClass}`}>
                  Пункты (каждый с новой строки)
                </span>
                <textarea
                  className={`${adminInputClass} py-3 min-h-[140px]`}
                  disabled={disabled}
                  value={group.items.join("\n")}
                  onChange={(e) =>
                    updateGroup(index, {
                      items: e.target.value
                        .split("\n")
                        .map((line) => line.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type RequirementsEditorProps = {
  requirements: ReadonlyArray<PositionRequirementV2>;
  dutyGroups: ReadonlyArray<PositionDutyGroup>;
  disabled: boolean;
  totalWeight: number;
  onChange: (requirements: PositionRequirementV2[]) => void;
};

function RequirementsEditor({
  requirements,
  dutyGroups,
  disabled,
  totalWeight,
  onChange,
}: RequirementsEditorProps): React.ReactElement {
  function updateRequirement(index: number, patch: Partial<PositionRequirementV2>): void {
    const next = requirements.map((r, i) => (i === index ? { ...r, ...patch } : r));
    onChange([...next]);
  }

  function removeRequirement(index: number): void {
    onChange(requirements.filter((_, i) => i !== index));
  }

  function addRequirement(): void {
    const id = `r_${crypto.randomUUID().slice(0, 8)}`;
    const defaultDutyRef = dutyGroups[0]?.id;
    onChange([
      ...requirements,
      {
        id,
        label: "Новое требование",
        evidence: null,
        type: "desired",
        weight: 2,
        ...(defaultDutyRef ? { duty_refs: [defaultDutyRef] } : {}),
      },
    ]);
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[15px] font-semibold text-[var(--admin-text)]">
          Требования <span className={adminPanelMutedTextClass}>(веса: {String(totalWeight)})</span>
        </h4>
        {!disabled ? (
          <button type="button" className={adminSecondaryMutedButtonClass} onClick={addRequirement}>
            + Требование
          </button>
        ) : null}
      </div>
      <ul className="space-y-3">
        {requirements.map((req, index) => (
          <RequirementRow
            key={req.id}
            req={req}
            index={index}
            dutyGroups={dutyGroups}
            disabled={disabled}
            onPatch={(patch) => updateRequirement(index, patch)}
            onRemove={() => removeRequirement(index)}
          />
        ))}
      </ul>
    </section>
  );
}

type RequirementRowProps = {
  req: PositionRequirementV2;
  index: number;
  dutyGroups: ReadonlyArray<PositionDutyGroup>;
  disabled: boolean;
  onPatch: (patch: Partial<PositionRequirementV2>) => void;
  onRemove: () => void;
};

function RequirementRow({
  req,
  index,
  dutyGroups,
  disabled,
  onPatch,
  onRemove,
}: RequirementRowProps): React.ReactElement {
  const evidenceEntry = POSITION_EVIDENCE_DICTIONARY.find((e) => e.evidence_id === req.evidence);
  const valueIsLevel =
    evidenceEntry?.allowed_levels && evidenceEntry.allowed_levels.length > 0;

  return (
    <li className="space-y-2 rounded-xl border border-[var(--admin-border)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-[12px] ${adminPanelMutedTextClass}`}>#{String(index + 1)}</span>
        {!disabled ? (
          <button type="button" className={adminSecondaryMutedButtonClass} onClick={onRemove}>
            Удалить
          </button>
        ) : null}
      </div>
      <label className="block space-y-1">
        <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Формулировка</span>
        <input
          className={adminInputClass}
          disabled={disabled}
          value={req.label}
          onChange={(e) => onPatch({ label: e.target.value })}
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1">
          <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Качество (evidence)</span>
          <select
            className={adminInputClass}
            disabled={disabled}
            value={req.evidence ?? ""}
            onChange={(e) => {
              const selected = e.target.value || "";
              const entry = POSITION_EVIDENCE_DICTIONARY.find((row) => row.evidence_id === selected);
              if (entry?.unmeasured) {
                onPatch({
                  evidence: null,
                  label: entry.label,
                  recommendation: entry.recommendation,
                  op: undefined,
                  value: undefined,
                });
                return;
              }
              const evidence = selected || null;
              onPatch({
                evidence,
                ...(evidence
                  ? { op: "level_gte" as const, value: "medium" }
                  : { op: undefined, value: undefined }),
              });
            }}
          >
            <option value="">— неметрическое —</option>
            {POSITION_EVIDENCE_DICTIONARY.filter((entry) => !entry.unmeasured).map((entry) => (
              <option key={entry.evidence_id} value={entry.evidence_id}>
                {entry.label}
              </option>
            ))}
            {POSITION_EVIDENCE_DICTIONARY.filter((entry) => entry.unmeasured).map((entry) => (
              <option key={entry.evidence_id} value={entry.evidence_id}>
                {entry.label} (без измерения)
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Тип</span>
          <select
            className={adminInputClass}
            disabled={disabled}
            value={req.type}
            onChange={(e) => onPatch({ type: e.target.value as PositionRequirementV2["type"] })}
          >
            <option value="must">Обязательное</option>
            <option value="desired">Желательное</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Вес 1–3</span>
          <input
            type="number"
            min={1}
            max={3}
            className={adminInputClass}
            disabled={disabled}
            value={req.weight}
            onChange={(e) => onPatch({ weight: Math.min(3, Math.max(1, Number(e.target.value) || 1)) })}
          />
        </label>
        {req.evidence ? (
          <label className="space-y-1">
            <span className={`text-[12px] ${adminPanelMutedTextClass}`}>Порог</span>
            {valueIsLevel ? (
              <select
                className={adminInputClass}
                disabled={disabled}
                value={String(req.value ?? "medium")}
                onChange={(e) => onPatch({ value: e.target.value })}
              >
                {evidenceEntry!.allowed_levels!.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={adminInputClass}
                disabled={disabled}
                value={req.value === undefined ? "" : String(req.value)}
                placeholder="medium или число"
                onChange={(e) => {
                  const raw = e.target.value;
                  const asNum = Number(raw);
                  onPatch({
                    value: raw !== "" && !Number.isNaN(asNum) ? asNum : raw,
                  });
                }}
              />
            )}
          </label>
        ) : null}
      </div>
      {dutyGroups.length > 0 ? (
        <fieldset className="space-y-1">
          <legend className={`text-[12px] ${adminPanelMutedTextClass}`}>Связь с группами обязанностей</legend>
          <div className="flex flex-wrap gap-3">
            {dutyGroups.map((g) => {
              const checked = (req.duty_refs ?? []).includes(g.id);
              return (
                <label key={g.id} className="flex items-center gap-1.5 text-[13px]">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={checked}
                    onChange={(e) => {
                      const refs = new Set(req.duty_refs ?? []);
                      if (e.target.checked) {
                        refs.add(g.id);
                      } else {
                        refs.delete(g.id);
                      }
                      onPatch({ duty_refs: [...refs] });
                    }}
                  />
                  {g.title || g.id}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}
    </li>
  );
}

type MotivationEditorProps = {
  motivation: {
    preferred: ReadonlyArray<string>;
    acceptable: ReadonlyArray<string>;
    undesired: ReadonlyArray<string>;
  };
  disabled: boolean;
  onChange: (value: {
    preferred: string[];
    acceptable: string[];
    undesired: string[];
  }) => void;
};

function MotivationEditor({
  motivation,
  disabled,
  onChange,
}: MotivationEditorProps): React.ReactElement {
  function linesToList(text: string): string[] {
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return (
    <section className="space-y-2">
      <h4 className="text-[15px] font-semibold text-[var(--admin-text)]">Мотивационный профиль</h4>
      <div className="grid gap-3 lg:grid-cols-3">
        {(
          [
            ["preferred", "Предпочтительно"],
            ["acceptable", "Допустимо"],
            ["undesired", "Нежелательно"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block space-y-1">
            <span className={`text-[12px] ${adminPanelMutedTextClass}`}>{label}</span>
            <textarea
              className={`${adminInputClass} min-h-[64px]`}
              disabled={disabled}
              value={motivation[key].join("\n")}
              onChange={(e) =>
                onChange({
                  preferred: key === "preferred" ? linesToList(e.target.value) : [...motivation.preferred],
                  acceptable:
                    key === "acceptable" ? linesToList(e.target.value) : [...motivation.acceptable],
                  undesired: key === "undesired" ? linesToList(e.target.value) : [...motivation.undesired],
                })
              }
            />
          </label>
        ))}
      </div>
    </section>
  );
}