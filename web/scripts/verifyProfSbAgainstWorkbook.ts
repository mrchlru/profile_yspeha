/**
 * Сверка computeProfSbScore с пересчётом PROF_SB_2026.xlsm.
 * Вход: test-fixtures/prof-sb/workbook_cases.json — случаи { data: {строка листа Data: индекс ответа}, xl: {E20..E86} }.
 * Индексы переводятся в ответы так же, как в выпадающих списках книги.
 * Годы — по фактической формуле книги (2027 − индекс), чтобы сравнение было один к одному.
 */
import fs from "fs";
import { computeProfSbScore, type ProfSbInput, type YearMonth } from "../src/lib/profSb/computeProfSbScore";

const ASOF = new Date(Date.UTC(2025, 8, 14));
const yr = (i: number) => (i <= 1 ? null : 2027 - i);
const ym = (m: number, y: number): YearMonth | null => (m <= 1 || y <= 1 ? null : { year: 2027 - y, month: m - 1 });
const pick = <T,>(i: number, list: T[]): T | null => (i <= 1 ? null : list[i - 2] ?? null);

function toInput(d: Record<string, number>): ProfSbInput {
  const g = (r: number) => d[String(r)];
  const childAges = [10, 11, 12, 13, 14]
    .map((r) => g(r))
    .filter((i) => i >= 2)
    .map((i) => (["under_2", "2_7", "7_12", "12_18", "over_18"] as const)[i - 2]);
  const trainings = [0, 1, 2, 3, 4, 5].map((t) => {
    const b = 31 + 4 * t;
    return { end: ym(g(b), g(b + 1)), paidBy: pick(g(b + 2), ["self", "employer"] as const) };
  });
  const special = [0, 1, 2, 3, 4, 5, 6].map((s) => {
    const b = 55 + 3 * s;
    return {
      role: pick(g(b), ["executor", "leader"] as const),
      withinProject: g(b + 1) === 2 ? true : g(b + 1) === 3 ? false : null,
      moreThanYear: g(b + 2) === 3 ? true : g(b + 2) === 2 ? false : null,
    };
  });
  const langs = [89, 91, 93, 95, 97, 99]
    .map((r) => pick(g(r), ["perfect", "conversational", "intermediate", "dictionary", "beginner"] as const))
    .filter((x): x is NonNullable<typeof x> => x != null);
  const subs = ["none", "1_9", "10_19", "20_29", "30_49", "50_249", "250_700", "over_700"] as const;
  const prev = [0, 1, 2, 3]
    .map((k) => {
      const b = 105 + 7 * k;
      return {
        start: ym(g(b), g(b + 1)),
        end: ym(g(b + 2), g(b + 3)),
        matchesEducation: g(b + 4) === 2 ? true : g(b + 4) === 3 ? false : null,
        leaveReason: pick(g(b + 5), ["internal_move", "other_company", "other"] as const),
        subordinates: pick(g(b + 6), [...subs]),
      };
    });
  const by = yr(g(7));
  return {
    filledAt: ASOF,
    sex: pick(g(4), ["male", "female"] as const),
    birthDate: by ? new Date(Date.UTC(by, g(6) - 2, g(5) - 1)) : null,
    married: g(8) <= 1 ? null : g(8) === 4 || g(8) === 5,
    childrenCount: g(9) <= 1 ? null : g(9) - 2,
    childrenAges: childAges,
    childrenCare: pick(g(15), ["nursery", "grandparents", "nanny", "parent", "other"] as const),
    registration: pick(g(16), ["same_city", "suburb", "far", "abroad"] as const),
    commute: pick(g(17), ["lt_30", "30_60", "gt_60", "gt_120"] as const),
    dependents: pick(g(18), ["self", "plus_1", "plus_2", "plus_3_4"] as const),
    bankCredit: pick(g(19), ["none", "x1_5", "x5_20", "x20_50", "gt_50"] as const),
    companyCredit: pick(g(20), ["none", "x1_5", "x5_20", "x20_50", "gt_50"] as const),
    baseEducation: pick(g(21), [
      "incomplete_secondary", "secondary", "vocational", "higher_extramural", "higher_evening", "higher_full_time", "two_higher",
    ] as const),
    additionalEducation: (["none", "mba", "candidate", "doctor"] as const)[g(22) - 1],
    educationEndYears: [24, 26, 28, 30].map((r) => yr(g(r))),
    trainings,
    specialExperience: special,
    languages: langs,
    currentJob: {
      start: ym(g(101), g(102)),
      matchesEducation: g(103) === 2 ? true : g(103) === 3 ? false : null,
      subordinates: pick(g(104), [...subs]),
    },
    previousJobs: prev,
  };
}

const files = process.argv.slice(2);
let n = 0, bad = 0;
const map: Record<string, string> = {
  E20: "education", E34: "environment", E45: "specialExperience", E56: "management",
  E62: "professionalExperience", E69: "marginality", E81: "ageTenure",
};
for (const f of files) {
  for (const c of JSON.parse(fs.readFileSync(f, "utf8"))) {
    n++;
    const r = computeProfSbScore(toInput(c.data));
    const got: Record<string, number> = { ...Object.fromEntries(Object.entries(map).map(([k, v]) => [k, r.blocks[v as keyof typeof r.blocks]])), E84: r.profSb, E85: r.environment, E86: r.experience };
    const diffs = Object.keys(got).filter((k) => Math.abs(got[k] - c.xl[k]) > 1e-9 * Math.max(1, Math.abs(c.xl[k])));
    if (diffs.length) {
      bad++;
      console.log("MISMATCH", f, diffs.map((k) => `${k}: ts=${got[k]} xl=${c.xl[k]}`).join("; "));
    }
  }
}
console.log(`cases=${n} mismatches=${bad}`);
