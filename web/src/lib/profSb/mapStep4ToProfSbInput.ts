import type {
  ProfSbAdditionalEducation,
  ProfSbBaseEducation,
  ProfSbChildAge,
  ProfSbChildrenCare,
  ProfSbCommute,
  ProfSbCredit,
  ProfSbInput,
  ProfSbJob,
  ProfSbLanguageLevel,
  ProfSbLeaveReason,
  ProfSbRegistration,
  ProfSbSpecialExperience,
  ProfSbSubordinates,
  ProfSbTraining,
  YearMonth,
} from "@/lib/profSb/computeProfSbScore";
import type { Step4CourseEntry, Step4Data, Step4SpecialExperienceEntry, Step4WorkPlace } from "@/lib/step4/step4Types";

/** Семь фиксированных направлений спецопыта (лист forms книги). */
export const PROF_SB_SPECIAL_DIRECTION_KEYS = [
  "business_processes",
  "budgeting",
  "motivation",
  "edms",
  "methodologies",
  "audits",
  "strategy",
] as const;

const SPECIAL_KEYWORD_HINTS: ReadonlyArray<{ key: (typeof PROF_SB_SPECIAL_DIRECTION_KEYS)[number]; words: string[] }> = [
  { key: "business_processes", words: ["бизнес-процесс", "бизнес процесс", "процесс"] },
  { key: "budgeting", words: ["бюджет"] },
  { key: "motivation", words: ["мотивац"] },
  { key: "edms", words: ["эдо", "документооборот", "электрон"] },
  { key: "methodologies", words: ["методолог", "техническ", " тз", "задани"] },
  { key: "audits", words: ["аудит", "проверк", "контрол"] },
  { key: "strategy", words: ["стратег", "показател", "kpi"] },
];

/**
 * Преобразует `Step4Data` в вход методики «Проф СБ» (с миграцией старых значений анкеты).
 */
export function mapStep4ToProfSbInput(step4: Step4Data, filledAt: Date): ProfSbInput {
  const personal = step4.personal;
  return {
    filledAt,
    sex: personal.gender === "male" || personal.gender === "female" ? personal.gender : null,
    birthDate: _parseIsoDate(personal.birthDate),
    married: _mapMarried(personal.maritalStatus),
    childrenCount: _parseChildrenCount(personal.childrenCount),
    childrenAges: _mapChildrenAges(personal, filledAt),
    childrenCare: _mapChildrenCare(personal),
    registration: _mapRegistration(personal),
    commute: _mapCommute(personal.travelTime),
    dependents: _mapDependents(personal.dependentsCount),
    bankCredit: _mapCredit(personal.creditSalaries),
    companyCredit: _mapCredit(personal.companyCreditSalaries),
    baseEducation: _mapBaseEducation(step4.educationLevel),
    additionalEducation: _mapAdditionalEducation(step4.additionalEducation),
    educationEndYears: step4.educationEntries
      .slice(0, 4)
      .map((e) => _parseYear(e.yearEnd)),
    trainings: step4.courses.slice(0, 6).map((c) => _mapTraining(c)),
    specialExperience: _mapSpecialExperience(step4.specialExperience),
    languages: step4.languages
      .slice(0, 6)
      .map((l) => _mapLanguageLevel(l.level))
      .filter((l): l is ProfSbLanguageLevel => l !== null),
    currentJob: _mapCurrentJob(step4.currentWork),
    previousJobs: step4.previousWork.slice(0, 4).map((w) => _mapPreviousJob(w)),
  };
}

function _mapMarried(maritalStatus: string): boolean | null {
  if (!maritalStatus) {
    return null;
  }
  if (maritalStatus === "married" || maritalStatus === "partner") {
    return true;
  }
  if (maritalStatus === "single" || maritalStatus === "divorced" || maritalStatus === "widowed") {
    return false;
  }
  return null;
}

function _parseChildrenCount(raw: string): number | null {
  const n = _parseIntLoose(raw);
  if (n === null) {
    return raw.trim() === "0" ? 0 : null;
  }
  return Math.min(Math.max(n, 0), 8);
}

function _mapChildrenAges(personal: Step4Data["personal"], filledAt: Date): ProfSbChildAge[] {
  const list = personal.childrenBirthDateList;
  if (Array.isArray(list) && list.length > 0) {
    return list
      .slice(0, 5)
      .map((d) => _childAgeGroupFromBirthDate(_parseIsoDate(d), filledAt))
      .filter((g): g is ProfSbChildAge => g !== null);
  }
  const text = personal.childrenBirthDates.trim();
  if (!text) {
    return [];
  }
  const ages: ProfSbChildAge[] = [];
  for (const part of text.split(/[,;]+/)) {
    const date = _parseLegacyChildBirthDate(part.trim());
    const group = _childAgeGroupFromBirthDate(date, filledAt);
    if (group) {
      ages.push(group);
    }
    if (ages.length >= 5) {
      break;
    }
  }
  return ages;
}

function _childAgeGroupFromBirthDate(birth: Date | null, filledAt: Date): ProfSbChildAge | null {
  if (!birth) {
    return null;
  }
  const years = (filledAt.getTime() - birth.getTime()) / (365.25 * 86_400_000);
  if (years < 0) {
    return null;
  }
  if (years < 2) {
    return "under_2";
  }
  if (years < 7) {
    return "2_7";
  }
  if (years < 12) {
    return "7_12";
  }
  if (years < 18) {
    return "12_18";
  }
  return "over_18";
}

function _mapChildrenCare(personal: Step4Data["personal"]): ProfSbChildrenCare | null {
  const raw = personal.childrenCare?.trim();
  if (!raw) {
    return null;
  }
  const allowed: ProfSbChildrenCare[] = ["nursery", "grandparents", "nanny", "parent", "other"];
  return allowed.includes(raw as ProfSbChildrenCare) ? (raw as ProfSbChildrenCare) : null;
}

function _mapRegistration(personal: Step4Data["personal"]): ProfSbRegistration | null {
  const reg = personal.registration?.trim();
  if (reg) {
    const allowed: ProfSbRegistration[] = ["same_city", "suburb", "far", "abroad"];
    if (allowed.includes(reg as ProfSbRegistration)) {
      return reg as ProfSbRegistration;
    }
  }
  return null;
}

function _mapCommute(travelTime: string): ProfSbCommute | null {
  if (!travelTime) {
    return null;
  }
  const map: Record<string, ProfSbCommute> = {
    "<30": "lt_30",
    "30-60": "30_60",
    "60-90": "gt_60",
    ">90": "gt_60",
    lt_30: "lt_30",
    "30_60": "30_60",
    gt_60: "gt_60",
    gt_120: "gt_120",
  };
  return map[travelTime] ?? null;
}

function _mapDependents(dependentsCount: string): ProfSbInput["dependents"] {
  const n = _parseIntLoose(dependentsCount);
  if (n === null || n <= 0) {
    return "self";
  }
  if (n === 1) {
    return "plus_1";
  }
  if (n === 2) {
    return "plus_2";
  }
  return "plus_3_4";
}

function _mapCredit(raw: string): ProfSbCredit | null {
  const n = _parseFloatLoose(raw);
  if (n === null || n <= 0) {
    return "none";
  }
  if (n <= 5) {
    return "x1_5";
  }
  if (n <= 20) {
    return "x5_20";
  }
  if (n <= 50) {
    return "x20_50";
  }
  return "gt_50";
}

function _mapBaseEducation(level: string): ProfSbBaseEducation | null {
  const map: Record<string, ProfSbBaseEducation> = {
    incomplete_secondary: "incomplete_secondary",
    secondary: "secondary",
    secondary_special: "vocational",
    vocational: "vocational",
    higher_part_time: "higher_extramural",
    higher_extramural: "higher_extramural",
    higher_evening: "higher_evening",
    higher_full_time: "higher_full_time",
    postgraduate: "higher_full_time",
    second_higher: "two_higher",
    two_higher: "two_higher",
    other: "incomplete_secondary",
  };
  return level ? map[level] ?? null : null;
}

function _mapAdditionalEducation(raw: string): ProfSbAdditionalEducation {
  const map: Record<string, ProfSbAdditionalEducation> = {
    none: "none",
    mba: "mba",
    candidate: "candidate",
    doctor: "doctor",
    professional_retraining: "none",
    qualification: "none",
    other: "none",
  };
  return raw ? map[raw] ?? "none" : "none";
}

function _mapTraining(course: Step4CourseEntry): ProfSbTraining {
  const end =
    course.endYear && course.endMonth
      ? { year: course.endYear, month: course.endMonth }
      : _parseCoursePeriodEnd(course.period);
  const paidBy = _mapCoursePaidBy(course.paidBy);
  return { end, paidBy };
}

function _mapCoursePaidBy(paidBy: string): ProfSbTraining["paidBy"] {
  const lowered = paidBy.toLowerCase();
  if (!paidBy) {
    return null;
  }
  if (lowered.includes("я") || lowered.includes("сам") || lowered.includes("self")) {
    return "self";
  }
  return "employer";
}

function _mapSpecialExperience(entries: Step4SpecialExperienceEntry[]): ProfSbSpecialExperience[] {
  const byKey = new Map<number, Step4SpecialExperienceEntry>();
  for (const entry of entries) {
    const idx = _resolveSpecialDirectionIndex(entry);
    if (idx !== null && !byKey.has(idx)) {
      byKey.set(idx, entry);
    }
  }
  return PROF_SB_SPECIAL_DIRECTION_KEYS.map((_, index) => {
    const entry = byKey.get(index);
    if (!entry) {
      return { role: null, withinProject: null, moreThanYear: null };
    }
    return _mapSpecialRow(entry);
  });
}

function _resolveSpecialDirectionIndex(entry: Step4SpecialExperienceEntry): number | null {
  if (entry.directionKey && PROF_SB_SPECIAL_DIRECTION_KEYS.includes(entry.directionKey as (typeof PROF_SB_SPECIAL_DIRECTION_KEYS)[number])) {
    return PROF_SB_SPECIAL_DIRECTION_KEYS.indexOf(entry.directionKey as (typeof PROF_SB_SPECIAL_DIRECTION_KEYS)[number]);
  }
  const hay = `${entry.direction} ${entry.organization}`.toLowerCase();
  for (let i = 0; i < SPECIAL_KEYWORD_HINTS.length; i += 1) {
    const hint = SPECIAL_KEYWORD_HINTS[i];
    if (hint.words.some((w) => hay.includes(w))) {
      return i;
    }
  }
  return null;
}

function _mapSpecialRow(entry: Step4SpecialExperienceEntry): ProfSbSpecialExperience {
  const roleRaw = entry.role?.toLowerCase() ?? "";
  const role: ProfSbSpecialExperience["role"] =
    roleRaw === "leader" || roleRaw.includes("руковод")
      ? "leader"
      : roleRaw === "executor" || roleRaw.includes("исполн")
        ? "executor"
        : roleRaw
          ? "executor"
          : null;
  const withinProject =
    entry.withinProject === "yes" ? true : entry.withinProject === "no" ? false : null;
  const moreThanYear =
    entry.duration === "gt_1y" || entry.duration === "gt_3y" || entry.duration === "1_3y"
      ? true
      : entry.duration === "lt_1y" || entry.duration === "lt_3m"
        ? false
        : null;
  return { role, withinProject, moreThanYear };
}

function _mapLanguageLevel(level: string): ProfSbLanguageLevel | null {
  const map: Record<string, ProfSbLanguageLevel> = {
    native: "perfect",
    fluent: "perfect",
    advanced: "conversational",
    intermediate: "intermediate",
    beginner: "beginner",
    perfect: "perfect",
    conversational: "conversational",
    dictionary: "dictionary",
  };
  return level ? map[level] ?? null : null;
}

function _mapCurrentJob(work: Step4WorkPlace): ProfSbJob | null {
  return {
    start: _parseYearMonth(work.startDate),
    matchesEducation: work.matchesEducation === "yes" ? true : work.matchesEducation === "no" ? false : null,
    subordinates: _mapSubordinates(work.subordinates),
  };
}

function _mapPreviousJob(work: Step4WorkPlace): ProfSbJob {
  return {
    start: _parseYearMonth(work.startDate),
    end: _parseYearMonth(work.endDate),
    matchesEducation: work.matchesEducation === "yes" ? true : work.matchesEducation === "no" ? false : null,
    subordinates: _mapSubordinates(work.subordinates),
    leaveReason: _mapLeaveReason(work.leaveReason, work.leaveReasonKind),
  };
}

function _mapLeaveReason(text: string, kind?: string): ProfSbLeaveReason | null {
  if (kind === "internal_move" || kind === "other_company" || kind === "other") {
    return kind;
  }
  const lowered = text.toLowerCase();
  if (lowered.includes("должност") && lowered.includes("компан")) {
    return "internal_move";
  }
  if (lowered.includes("смен") && lowered.includes("мест")) {
    return "other_company";
  }
  return text.trim() ? "other" : null;
}

function _mapSubordinates(raw: string): ProfSbSubordinates | null {
  const n = _parseIntLoose(raw);
  if (n === null) {
    return raw.trim() === "0" ? "none" : null;
  }
  if (n <= 0) {
    return "none";
  }
  if (n <= 9) {
    return "1_9";
  }
  if (n <= 19) {
    return "10_19";
  }
  if (n <= 29) {
    return "20_29";
  }
  if (n <= 49) {
    return "30_49";
  }
  if (n <= 249) {
    return "50_249";
  }
  if (n <= 700) {
    return "250_700";
  }
  return "over_700";
}

function _parseIsoDate(value: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function _parseLegacyChildBirthDate(part: string): Date | null {
  const dmy = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(part);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return _parseIsoDate(part);
}

function _parseYear(raw: string): number | null {
  const y = _parseIntLoose(raw);
  if (y === null || y < 1950 || y > 2100) {
    return null;
  }
  return y;
}

function _parseYearMonth(raw: string): YearMonth | null {
  if (!raw) {
    return null;
  }
  const ym = /^(\d{4})-(\d{1,2})$/.exec(raw.trim());
  if (ym) {
    const year = Number(ym[1]);
    const month = Number(ym[2]);
    if (month >= 1 && month <= 12) {
      return { year, month };
    }
  }
  const y = _parseYear(raw);
  return y ? { year: y, month: 1 } : null;
}

function _parseCoursePeriodEnd(period: string): YearMonth | null {
  const matches = [...period.matchAll(/(\d{1,2})[./](\d{4})|(\d{4})/g)];
  const last = matches.at(-1);
  if (!last) {
    return null;
  }
  if (last[3]) {
    return { year: Number(last[3]), month: 1 };
  }
  const month = Number(last[1]);
  const year = Number(last[2]);
  if (month >= 1 && month <= 12) {
    return { year, month };
  }
  return null;
}

function _parseIntLoose(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) {
    return null;
  }
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : null;
}

function _parseFloatLoose(raw: string): number | null {
  const normalized = raw.replace(",", ".").replace(/[^\d.]/g, "");
  if (!normalized) {
    return null;
  }
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : null;
}