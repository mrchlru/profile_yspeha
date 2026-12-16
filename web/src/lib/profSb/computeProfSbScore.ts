/**
 * Методика «Проф СБ» — подсчёт показателей по анкете.
 *
 * Перенос расчёта из рабочей книги PROF_SB_2026.xlsm (листы «Расчет» и «var»).
 * Коэффициенты и пороги совпадают с книгой один в один; проверено сравнением
 * с пересчётом самой книги (см. `scripts/verifyProfSbAgainstWorkbook.ts`).
 *
 * Отличия от книги (сделаны осознанно, см. PROF_SB_NOTES ниже):
 *  1. Годы берутся настоящие. В книге все выпадающие списки лет сдвинуты на год
 *     (выбран 2026 — в расчёт попадает 2025), это ошибка книги.
 *  2. День рождения 29 считается как 29 (в книге — как 28).
 *  3. Дата расчёта — дата заполнения анкеты, а не «сегодня»: результат не меняется со временем.
 *
 * Итоговые показатели:
 *  - profSb      = Образование × Окружение × СпецОпыт × Руководство × ПрофОпыт × Маргинальность × Возраст/стаж
 *  - education   = баллы блока «Образование» (E20)
 *  - environment = (Окружение − 1) × 100, в процентах (E85)
 *  - experience  = (СпецОпыт × Руководство × ПрофОпыт × Маргинальность × Возраст/стаж − 1) × 100 (E86)
 */

// ---------- Входные данные (варианты ответов анкеты «Проф СБ») ----------

export type YearMonth = { year: number; month: number }; // month 1..12

export type ProfSbBaseEducation =
  | "incomplete_secondary" // Неоконченное среднее (9 классов)
  | "secondary" // Среднее (11 классов)
  | "vocational" // Средне-специальное
  | "higher_extramural" // Высшее (заочное)
  | "higher_evening" // Высшее (вечернее)
  | "higher_full_time" // Высшее (очное)
  | "two_higher"; // Два высших

export type ProfSbAdditionalEducation = "none" | "mba" | "candidate" | "doctor";

export type ProfSbChildAge = "under_2" | "2_7" | "7_12" | "12_18" | "over_18";

export type ProfSbChildrenCare = "nursery" | "grandparents" | "nanny" | "parent" | "other";

export type ProfSbRegistration = "same_city" | "suburb" | "far" | "abroad";

export type ProfSbCommute = "lt_30" | "30_60" | "gt_60" | "gt_120";

export type ProfSbDependents = "self" | "plus_1" | "plus_2" | "plus_3_4";

/** Кредит в среднемесячных зарплатах. */
export type ProfSbCredit = "none" | "x1_5" | "x5_20" | "x20_50" | "gt_50";

export type ProfSbLanguageLevel = "perfect" | "conversational" | "intermediate" | "dictionary" | "beginner";

export type ProfSbSubordinates =
  | "none"
  | "1_9"
  | "10_19"
  | "20_29"
  | "30_49"
  | "50_249"
  | "250_700"
  | "over_700";

export type ProfSbLeaveReason = "internal_move" | "other_company" | "other";

export type ProfSbTraining = {
  /** Дата окончания курса (месяц и год). */
  end: YearMonth | null;
  paidBy: "self" | "employer" | null;
};

/** Строка блока «Специальный опыт» (в анкете 7 фиксированных направлений). */
export type ProfSbSpecialExperience = {
  role: "executor" | "leader" | null;
  withinProject: boolean | null;
  moreThanYear: boolean | null;
};

export type ProfSbJob = {
  start: YearMonth | null;
  /** Для текущей работы не задаётся. */
  end?: YearMonth | null;
  matchesEducation: boolean | null;
  subordinates: ProfSbSubordinates | null;
  /** Только для предыдущих мест. */
  leaveReason?: ProfSbLeaveReason | null;
};

export type ProfSbInput = {
  /** Дата заполнения анкеты. */
  filledAt: Date;
  sex: "male" | "female" | null;
  birthDate: Date | null;
  married: boolean | null;
  /** 0 — нет детей; 4 и больше — «более трёх». */
  childrenCount: number | null;
  /** Возрастные группы детей, до 5 записей. */
  childrenAges: ProfSbChildAge[];
  childrenCare: ProfSbChildrenCare | null;
  registration: ProfSbRegistration | null;
  commute: ProfSbCommute | null;
  dependents: ProfSbDependents | null;
  bankCredit: ProfSbCredit | null;
  companyCredit: ProfSbCredit | null;
  baseEducation: ProfSbBaseEducation | null;
  additionalEducation: ProfSbAdditionalEducation | null;
  /** Годы окончания учебных заведений, до 4 (null — не указан). */
  educationEndYears: Array<number | null>;
  /** До 6 курсов. */
  trainings: ProfSbTraining[];
  /** До 7 строк. */
  specialExperience: ProfSbSpecialExperience[];
  /** Уровни владения языками, до 6. */
  languages: ProfSbLanguageLevel[];
  currentJob: ProfSbJob | null;
  /** До 4 предыдущих мест работы, от последнего к более раннему. */
  previousJobs: ProfSbJob[];
};

export type ProfSbBlocks = {
  education: number; // E20
  environment: number; // E34 (множитель)
  specialExperience: number; // E45
  management: number; // E56
  professionalExperience: number; // E62
  marginality: number; // E69
  ageTenure: number; // E81
};

export type ProfSbResult = {
  /** Итоговый показатель «Проф СБ» (E84). */
  profSb: number;
  /** «Образование» (E20) — баллы. */
  education: number;
  /** «Окружение», % (E85). */
  environment: number;
  /** «Опыт», % (E86). */
  experience: number;
  blocks: ProfSbBlocks;
  /** Поля, которые не заполнены и посчитаны по правилу книги для пустого ответа. */
  missing: string[];
};

// ---------- Коэффициенты (лист «var») ----------

export const PROF_SB_COEFFICIENTS = {
  baseEducation: {
    incomplete_secondary: 15,
    secondary: 20,
    vocational: 30,
    higher_extramural: 40,
    higher_evening: 40,
    higher_full_time: 50,
    two_higher: 70,
  } as Record<ProfSbBaseEducation, number>,
  additionalEducation: { none: 0, mba: 15, candidate: 30, doctor: 50 } as Record<ProfSbAdditionalEducation, number>,
  /** Давность обучения: дни с окончания курса → коэффициент. */
  trainingRecency: [
    { maxDays: 400, k: 1 },
    { maxDays: 1130, k: 0.95 },
    { maxDays: 1850, k: 0.9 },
  ],
  trainingRecencyElse: 0.8,
  /** Давность базового образования: лет с окончания → коэффициент. */
  educationRecency: [
    { maxYears: 5, k: 1 },
    { maxYears: 8, k: 0.95 },
    { maxYears: 10, k: 0.9 },
  ],
  educationRecencyElse: 0.8,
  selfPaidTraining: 1.1,
  employerPaidTraining: 1,

  ageOver27: 1.01,
  ageUnder27: 1,
  registration: { same_city: 1.01, suburb: 1, far: 0.99, abroad: 0.985 } as Record<ProfSbRegistration, number>,
  married: 1,
  notMarried: 0.99,
  noChildren: 0.99,
  oneOrTwoChildren: 1,
  threePlusChildren: 1.02,
  womanUnder35NoChildren: 0.926,
  womanChildUnder7: 0.98,
  manChildUnder7: 0.99,
  childNursery: 0.96,
  commute: { lt_30: 1, "30_60": 0.99, gt_60: 0.985, gt_120: 0.975 } as Record<ProfSbCommute, number>,
  dependents: { self: 1, plus_1: 1.005, plus_2: 1.01, plus_3_4: 1.015 } as Record<ProfSbDependents, number>,
  bankCredit: { none: 1, x1_5: 1.005, x5_20: 1.01, x20_50: 1.015, gt_50: 1.02 } as Record<ProfSbCredit, number>,
  companyCredit: { none: 1, x1_5: 1.01, x5_20: 1.015, x20_50: 1.02, gt_50: 1.025 } as Record<ProfSbCredit, number>,
  languagePerfect: 1.02,
  languageConversational: 1.01,

  specialExecutor: 1.01,
  specialLeader: 1.02,
  specialProject: 1.01,
  specialMoreThanYear: 1.01,
  specialMax: 1.1,

  /** Стаж на месте (дни) → коэффициент; используется только при наличии подчинённых. */
  tenure: [
    { maxDays: 730, k: 1.01 },
    { maxDays: 1100, k: 1.02 },
    { maxDays: 1460, k: 1.03 },
    { maxDays: 1825, k: 1.04 },
    { maxDays: 3650, k: 1.055 },
  ],
  tenureLong: 1.07,
  subordinates: {
    none: 0,
    "1_9": 1.01,
    "10_19": 1.02,
    "20_29": 1.03,
    "30_49": 1.04,
    "50_249": 1.05,
    "250_700": 1.07,
    over_700: 1.075,
  } as Record<ProfSbSubordinates, number>,

  /** Суммарный стаж по специальности, лет → коэффициент. */
  specialtyYears: [
    { maxYears: 3, k: 0.98 },
    { maxYears: 5, k: 1 },
    { maxYears: 10, k: 1.03 },
    { maxYears: 15, k: 1.07 },
  ],
  specialtyYearsElse: 1.1,
  notInSpecialtyNow: 0.94,

  shortJob: 0.98,
  shortJobYears: 0.83,
  marginalityLookbackYears: 8,

  /** Лимит лет на одной должности в зависимости от возраста. */
  tenureLimitByAge: [
    { maxAge: 30, years: 2 },
    { maxAge: 35, years: 3 },
    { maxAge: 40, years: 5 },
    { maxAge: 45, years: 7 },
  ],
  tenureLimitElse: 10,
  tenureLimitPenalty: 0.98,
} as const;

// ---------- Даты как в Excel ----------

const DAY_MS = 86_400_000;
/** Дни между датами (как разность серийных номеров Excel). */
function daysBetween(later: Date, earlier: Date): number {
  const a = Date.UTC(later.getUTCFullYear(), later.getUTCMonth(), later.getUTCDate());
  const b = Date.UTC(earlier.getUTCFullYear(), earlier.getUTCMonth(), earlier.getUTCDate());
  return Math.round((a - b) / DAY_MS);
}
function firstOfMonth(ym: YearMonth): Date {
  return new Date(Date.UTC(ym.year, ym.month - 1, 1));
}
function utcDate(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// ---------- Расчёт ----------

export function computeProfSbScore(input: ProfSbInput): ProfSbResult {
  const C = PROF_SB_COEFFICIENTS;
  const missing: string[] = [];
  const asOf = utcDate(input.filledAt);
  const fillYear = asOf.getUTCFullYear();

  // Блок 1. Образование (E3, E4, E17, E18, E20)
  if (!input.baseEducation) missing.push("baseEducation");
  const basePoints = input.baseEducation ? C.baseEducation[input.baseEducation] : C.baseEducation.incomplete_secondary;
  const addPoints = C.additionalEducation[input.additionalEducation ?? "none"];

  const recency: number[] = [];
  const trainings = input.trainings.slice(0, 6);
  for (let i = 0; i < 6; i++) {
    const t = trainings[i];
    if (!t?.end) {
      recency.push(C.trainingRecencyElse);
      continue;
    }
    const days = daysBetween(asOf, firstOfMonth(t.end));
    const band = C.trainingRecency.find((b) => days <= b.maxDays);
    recency.push(band ? band.k : C.trainingRecencyElse);
  }
  const endYears = input.educationEndYears.slice(0, 4);
  for (let i = 0; i < 4; i++) {
    const y = endYears[i];
    if (y == null) {
      recency.push(C.educationRecencyElse);
      continue;
    }
    const years = fillYear - y;
    const band = C.educationRecency.find((b) => years <= b.maxYears);
    recency.push(band ? band.k : C.educationRecencyElse);
  }
  const recencyK = Math.max(...recency);
  const paidK = trainings.some((t) => t.paidBy === "self") ? C.selfPaidTraining : C.employerPaidTraining;
  const education = (basePoints + addPoints) * recencyK * paidK;

  // Возраст
  if (!input.birthDate) missing.push("birthDate");
  const birth = input.birthDate ? utcDate(input.birthDate) : null;
  const ageDays = birth ? daysBetween(asOf, birth) : null;
  const ageYears = ageDays != null ? ageDays / 365 : 0;

  // Блок 2. Окружение (E23..E34)
  if (!input.sex) missing.push("sex");
  const isMale = input.sex === "male";
  const isFemale = input.sex === "female";
  const kAge = ageDays != null && ageDays >= 9862 ? C.ageOver27 : C.ageUnder27;
  if (!input.registration) missing.push("registration");
  const kReg = C.registration[input.registration ?? "abroad"];
  if (input.married == null) missing.push("married");
  const kMarried = input.married ? C.married : C.notMarried;

  if (input.childrenCount == null) missing.push("childrenCount");
  const children = input.childrenCount ?? 0;
  let kChildren: number;
  if (isFemale) {
    if (children === 0) kChildren = ageYears > 35 ? C.noChildren : C.womanUnder35NoChildren;
    else kChildren = children >= 3 ? C.threePlusChildren : C.oneOrTwoChildren;
  } else {
    kChildren = children >= 3 ? C.threePlusChildren : children === 0 ? C.noChildren : C.oneOrTwoChildren;
  }
  // Дети до 7 лет: в книге пустой пол считается по «женской» ветке.
  const under7 = input.childrenAges.slice(0, 5).some((a) => a === "under_2" || a === "2_7");
  const kUnder7 = under7 ? (isMale ? C.manChildUnder7 : C.womanChildUnder7) : 1;
  const kCare = !isMale && input.childrenCare === "nursery" ? C.childNursery : 1;
  if (!input.commute) missing.push("commute");
  const kCommute = C.commute[input.commute ?? "gt_120"];
  const kDependents = C.dependents[input.dependents ?? "self"];
  const kBank = C.bankCredit[input.bankCredit ?? "none"];
  const kCompany = C.companyCredit[input.companyCredit ?? "none"];
  let kLang = 1;
  for (const l of input.languages.slice(0, 6)) {
    if (l === "perfect") kLang *= C.languagePerfect;
    else if (l === "conversational") kLang *= C.languageConversational;
  }
  const environment =
    kAge * kReg * kMarried * kChildren * kUnder7 * kCare * kCommute * kDependents * kBank * kCompany * kLang;

  // Блок 3. Специальный опыт (E45)
  let special = 1;
  for (const s of input.specialExperience.slice(0, 7)) {
    if (s.role === "executor") special *= C.specialExecutor;
    else if (s.role === "leader") special *= C.specialLeader;
    if (s.withinProject) special *= C.specialProject;
    if (s.moreThanYear) special *= C.specialMoreThanYear;
  }
  special = Math.min(special, C.specialMax);

  // Блок 4. Руководство (E48..E56)
  const jobDays: number[] = [];
  const managementK: number[] = [];
  const tenureK = (days: number, longLimit: number) => {
    const band = C.tenure.find((b) => days < b.maxDays);
    if (band) return band.k;
    return days < longLimit ? C.tenureLong : 1;
  };
  const cur = input.currentJob;
  let curDays = 0;
  if (cur?.start) {
    curDays = daysBetween(asOf, firstOfMonth(cur.start));
    if (curDays > 40000) curDays = 0;
  } else {
    missing.push("currentJob.start");
  }
  jobDays.push(curDays);
  {
    const g = C.subordinates[cur?.subordinates ?? "none"];
    managementK.push(g === 0 ? 1 : tenureK(curDays, 40000) * g);
  }
  const prev = input.previousJobs.slice(0, 4);
  for (let i = 0; i < 4; i++) {
    const j = prev[i];
    const days = j?.start && j?.end ? daysBetween(firstOfMonth(j.end), firstOfMonth(j.start)) : 0;
    jobDays.push(days);
    const g = C.subordinates[j?.subordinates ?? "none"];
    managementK.push(g === 0 ? 1 : tenureK(days, 20000) * g);
  }
  const management = Math.max(...managementK);

  // Блок 5. Проф. опыт (E60..E62)
  let professional: number;
  if (cur?.matchesEducation) {
    let years = (curDays * 1) / 365;
    prev.forEach((j, i) => {
      if (j?.matchesEducation) years += jobDays[i + 1] / 365;
    });
    const band = C.specialtyYears.find((b) => years < b.maxYears);
    professional = band ? band.k : C.specialtyYearsElse;
  } else {
    if (cur?.matchesEducation == null) missing.push("currentJob.matchesEducation");
    professional = C.notInSpecialtyNow;
  }

  // Блок 6. Маргинальность (E68..E69)
  let marginality = 1;
  prev.forEach((j, i) => {
    if (!j || j.leaveReason === "internal_move") return;
    if (j.end && fillYear - j.end.year > C.marginalityLookbackYears) return;
    const years = jobDays[i + 1] / 365;
    if (years === 0) return;
    if (years < C.shortJobYears) marginality *= C.shortJob;
  });

  // Блок 7. Возраст и стаж на одном месте (E73..E81)
  const limitFor = (age: number) => {
    const band = C.tenureLimitByAge.find((b) => age <= b.maxAge);
    return band ? band.years : C.tenureLimitElse;
  };
  let ageTenure = 1;
  {
    const years = curDays / 365;
    const age = ageYears > 100 ? 0 : ageYears;
    const limit = limitFor(age);
    const ok = years <= C.tenureLimitByAge[0].years || years <= limit || years > 100;
    if (!ok) ageTenure *= C.tenureLimitPenalty;
  }
  prev.forEach((j, i) => {
    const years = jobDays[i + 1] / 365;
    const endDate = j?.end ? firstOfMonth(j.end) : null;
    const age = endDate && birth ? daysBetween(endDate, birth) / 365 : 0;
    const limit = limitFor(age);
    const ok = years <= C.tenureLimitByAge[0].years || years <= limit;
    if (!ok) ageTenure *= C.tenureLimitPenalty;
  });

  const blocks: ProfSbBlocks = {
    education,
    environment,
    specialExperience: special,
    management,
    professionalExperience: professional,
    marginality,
    ageTenure,
  };
  const experienceProduct = special * management * professional * marginality * ageTenure;
  return {
    profSb: education * environment * experienceProduct,
    education,
    environment: (environment - 1) * 100,
    experience: (experienceProduct - 1) * 100,
    blocks,
    missing,
  };
}
