export type NormalizePositionReportMissingHint = {
  requirement_id: string;
  quality: string;
  recommendation?: string | null;
};

/**
 * Приводит ответ Claude к полям `positionReportAiSchema`, когда модель меняет имена
 * или отдаёт строки вместо объектов (частый сбой на стенде).
 */
export function normalizePositionReportAiJson(
  raw: unknown,
  context?: { missing?: ReadonlyArray<NormalizePositionReportMissingHint> }
): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return raw;
  }
  const src = raw as Record<string, unknown>;
  const missingHints = context?.missing ?? [];

  return {
    summary: _asNonEmptyString(src.summary) ?? _asNonEmptyString(src.итог) ?? "Заключение по должности.",
    verdict_note:
      _asNonEmptyString(src.verdict_note) ??
      _asNonEmptyString(src.verdict) ??
      _asNonEmptyString(src.вердикт) ??
      "Вердикт по данным расчёта.",
    flaws: _normalizeFlaws(src.flaws),
    strengths: _normalizeStrengths(src.strengths),
    conditions: _normalizeStringList(src.conditions, 5),
    psych_state:
      _asNonEmptyString(src.psych_state) ??
      _asNonEmptyString(src.psych) ??
      "Оценка состояния по доступным показателям.",
    motivation: _normalizeMotivation(src.motivation),
    missing: _normalizeMissing(src.missing, missingHints),
  };
}

function _normalizeFlaws(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.slice(0, 6).map((row, index) => {
    if (typeof row === "string") {
      const text = row.trim() || `Недостаток ${String(index + 1)}`;
      return {
        title: text.slice(0, 120),
        short: text,
        requirement_ids: [],
        duty_refs: [],
        data: text,
        impact: text,
        action: "Проверить на практике в течение 3 месяцев.",
      };
    }
    if (!row || typeof row !== "object") {
      return {
        title: `Недостаток ${String(index + 1)}`,
        short: "Нет формулировки.",
        requirement_ids: [],
        duty_refs: [],
        data: "Нет данных.",
        impact: "Влияние не указано.",
        action: "Уточнить у руководителя.",
      };
    }
    const obj = row as Record<string, unknown>;
    const title =
      _pickString(obj, ["title", "name", "название", "quality", "качество"]) ??
      `Недостаток ${String(index + 1)}`;
    const short =
      _pickString(obj, ["short", "summary", "text", "описание", "кратко"]) ?? title;
    const data =
      _pickString(obj, ["data", "данные", "evidence", "result"]) ?? short;
    const impact =
      _pickString(obj, [
        "impact",
        "meaning",
        "влияние",
        "что это значит для должности",
        "что_это_значит",
      ]) ?? short;
    const action =
      _pickString(obj, ["action", "что делать", "что_делать", "recommendation"]) ??
      "Проверить на практике в течение 3 месяцев.";
    return {
      title,
      short,
      requirement_ids: _normalizeIdList(obj.requirement_ids ?? obj.ids ?? obj.req_ids),
      duty_refs: _normalizeIdList(obj.duty_refs ?? obj.duties ?? obj.обязанности),
      data,
      impact,
      action,
    };
  });
}

function _normalizeStrengths(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.slice(0, 4).map((row, index) => {
    if (typeof row === "string") {
      const text = row.trim() || `Сильная сторона ${String(index + 1)}`;
      return { title: text.slice(0, 120), text, requirement_ids: [] };
    }
    if (!row || typeof row !== "object") {
      return {
        title: `Сильная сторона ${String(index + 1)}`,
        text: "Нет формулировки.",
        requirement_ids: [],
      };
    }
    const obj = row as Record<string, unknown>;
    const title =
      _pickString(obj, ["title", "name", "название", "quality", "качество"]) ??
      `Сильная сторона ${String(index + 1)}`;
    const text =
      _pickString(obj, ["text", "short", "summary", "описание"]) ?? title;
    return {
      title,
      text,
      requirement_ids: _normalizeIdList(obj.requirement_ids ?? obj.ids ?? obj.req_ids),
    };
  });
}

function _normalizeMotivation(value: unknown): Record<string, string> {
  if (typeof value === "string" && value.trim()) {
    const text = value.trim();
    return {
      summary: text,
      works: text,
      not_works: "Давить только на финансовую мотивацию без учёта профиля.",
      must: "Согласовать ожидания с руководителем в первые 2 недели.",
    };
  }
  const obj =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    summary:
      _pickString(obj, ["summary", "leading", "итог", "тип"]) ?? "Не определено",
    works:
      _pickString(obj, ["works", "works_with", "работает", "что работает"]) ??
      "Подобрать мотивацию по фактическим данным.",
    not_works:
      _pickString(obj, ["not_works", "does_not_work", "не работает", "что не работает"]) ??
      "Давить только на финансовую мотивацию без учёта профиля.",
    must:
      _pickString(obj, ["must", "need", "нужно", "обязательно"]) ??
      "Согласовать ожидания с руководителем в первые 2 недели.",
  };
}

function _normalizeMissing(
  value: unknown,
  hints: ReadonlyArray<{ requirement_id: string; quality: string; recommendation?: string | null }>
): unknown[] {
  if (!Array.isArray(value)) {
    return hints.slice(0, 10).map((row) => ({
      requirement_id: row.requirement_id,
      why: "Показатель не оценивался.",
      what_to_pass: row.recommendation ?? row.quality,
    }));
  }
  return value.slice(0, 10).map((row, index) => {
    const hint = hints[index];
    if (typeof row === "string") {
      const text = row.trim() || hint?.quality || `Недостающие данные ${String(index + 1)}`;
      return {
        requirement_id: hint?.requirement_id ?? `missing_${String(index + 1)}`,
        why: text,
        what_to_pass: hint?.recommendation ?? hint?.quality ?? text,
      };
    }
    if (!row || typeof row !== "object") {
      return {
        requirement_id: hint?.requirement_id ?? `missing_${String(index + 1)}`,
        why: "Показатель не оценивался.",
        what_to_pass: hint?.quality ?? "Дополнительная оценка",
      };
    }
    const obj = row as Record<string, unknown>;
    return {
      requirement_id:
        _pickString(obj, ["requirement_id", "id", "req_id"]) ??
        hint?.requirement_id ??
        `missing_${String(index + 1)}`,
      why:
        _pickString(obj, ["why", "reason", "почему", "text"]) ??
        "Показатель не оценивался.",
      what_to_pass:
        _pickString(obj, ["what_to_pass", "pass", "что пройти", "recommendation"]) ??
        hint?.quality ??
        "Дополнительная оценка",
    };
  });
}

function _normalizeStringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((row) => (typeof row === "string" ? row.trim() : _asNonEmptyString(row) ?? ""))
    .filter((row) => row.length > 0)
    .slice(0, max);
}

function _normalizeIdList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((row) => (typeof row === "string" ? row.trim() : ""))
    .filter((row) => row.length > 0)
    .slice(0, 8);
}

function _pickString(obj: Record<string, unknown>, keys: ReadonlyArray<string>): string | null {
  for (const key of keys) {
    const direct = _asNonEmptyString(obj[key]);
    if (direct) {
      return direct;
    }
    const lower = key.toLowerCase();
    for (const [k, v] of Object.entries(obj)) {
      if (k.toLowerCase() === lower) {
        const found = _asNonEmptyString(v);
        if (found) {
          return found;
        }
      }
    }
  }
  return null;
}

function _asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
