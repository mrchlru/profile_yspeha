import type {
  PositionProfileFormBlock,
  PositionRequirementV2,
  PositionStopFactorV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

export const POSITION_PROFILE_LABEL_COLS = [2, 20] as const;
export const POSITION_PROFILE_VALUE_COL = { 2: 15, 20: 34 } as const;
export const POSITION_PROFILE_TITLE_ROW = 1;
export const POSITION_PROFILE_TITLE_COL = 14;

export type PositionProfileBlankFormRule = {
  test: (label: string) => boolean;
  field: keyof PositionProfileFormBlock;
};

export type PositionProfileBlankRequirementRule = {
  test: (label: string) => boolean;
  id: string;
  label: string;
  evidence: string;
  op: PositionRequirementV2["op"];
  type: "must" | "desired";
  weight: number;
  isStopFactor?: boolean;
};

/** Подписи бланка → поля формы (ТЗ 2.5.3). */
export const POSITION_PROFILE_FORM_RULES: ReadonlyArray<PositionProfileBlankFormRule> = [
  { test: (l) => l.includes("возрастные ограничения"), field: "age" },
  { test: (l) => l === "пол" || l.startsWith("пол "), field: "sex" },
  { test: (l) => l.includes("семейное положение"), field: "marital_status" },
  { test: (l) => l.includes("профильное образование"), field: "education" },
  { test: (l) => l.includes("опыт работы"), field: "experience" },
  { test: (l) => l.includes("место в организационной структуре"), field: "subsystem" },
  { test: (l) => l.includes("отношение к подсистеме"), field: "subsystem" },
  { test: (l) => l.includes("непосредственный руководитель"), field: "manager" },
  { test: (l) => l.includes("подчиненные"), field: "subordinates" },
  {
    test: (l) => l.includes("осуществлять взимодействи") || l.includes("взаимодействи"),
    field: "interactions",
  },
  { test: (l) => l.includes("характер работы"), field: "work_character" },
  { test: (l) => l.includes("ключевые компетенции"), field: "competencies" },
];

/** Дополнительные требования (ТЗ 2.5.5). */
export const POSITION_PROFILE_REQUIREMENT_RULES: ReadonlyArray<PositionProfileBlankRequirementRule> =
  [
    {
      test: (l) =>
        l.includes("iq") &&
        !l.includes("проф сб") &&
        !l.includes("суммарный") &&
        (l.includes("результат теста") || l.includes("тест") && l.includes("не ниже")),
      id: "r_cfit_iq",
      label: "IQ (CFIT)",
      evidence: "cfit.iq",
      op: "raw_gte",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("коммуникативных способностей"),
      id: "r_kos_comm",
      label: "Коммуникативные способности (КОС)",
      evidence: "kos.communication",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("организаторских способностей"),
      id: "r_kos_org",
      label: "Организаторские способности (КОС)",
      evidence: "kos.organization",
      op: "raw_gte",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("психоэмоционального истощения"),
      id: "r_pi",
      label: "Психоэмоциональное истощение (ПИ)",
      evidence: "rukavishnikov.PI",
      op: "raw_lte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("личностного") && l.includes("отдаления"),
      id: "r_lo",
      label: "Личностное отдаление (ЛО)",
      evidence: "rukavishnikov.LO",
      op: "raw_lte",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("профессиональной мотивации"),
      id: "r_pm",
      label: "Профессиональная мотивация (ПМ)",
      evidence: "rukavishnikov.PM",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("желательный") && l.includes("герчикова"),
      id: "r_gerch_in",
      label: "Желательный мотивационный тип (Герчиков)",
      evidence: "gerchikov.primary",
      op: "in",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("недопустимый") && l.includes("герчикова"),
      id: "r_gerch_not_in",
      label: "Недопустимый мотивационный тип (Герчиков)",
      evidence: "gerchikov.primary",
      op: "not_in",
      type: "must",
      weight: 3,
      isStopFactor: true,
    },
    {
      test: (l) => l.includes("желательные типы поведения") && l.includes("конфликт"),
      id: "r_thomas_in",
      label: "Желательные стили конфликта (Томас–Килманн)",
      evidence: "thomas.dominant",
      op: "in",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("недопустимые типы поведения") && l.includes("конфликт"),
      id: "r_thomas_not_in",
      label: "Недопустимые стили конфликта (Томас–Килманн)",
      evidence: "thomas.dominant",
      op: "not_in",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("кейрси"),
      id: "r_keirsey",
      label: "Предпочтительный психотип (Кейрси)",
      evidence: "keirsey.type",
      op: "in",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("«проф сб»") && l.includes("опыт"),
      id: "r_profsb_exp",
      label: "Проф СБ: опыт",
      evidence: "profsb.experience",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("«проф сб»") && l.includes("окружение"),
      id: "r_profsb_env",
      label: "Проф СБ: окружение",
      evidence: "profsb.environment",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("«проф сб»") && l.includes("образование"),
      id: "r_profsb_edu",
      label: "Проф СБ: образование",
      evidence: "profsb.education",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) =>
        l.includes("«проф сб»") &&
        !l.includes("опыт") &&
        !l.includes("окружение") &&
        !l.includes("образование"),
      id: "r_profsb_total",
      label: "Проф СБ: общий",
      evidence: "profsb.total",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("iq") && l.includes("проф сб"),
      id: "r_iq_profsb",
      label: "IQ + Проф СБ",
      evidence: "derived.iq_plus_profsb",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("логическим тестам"),
      id: "r_logic_sum",
      label: "Логические тесты (сумма)",
      evidence: "logic.sum",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
  ];

/**
 * Нормализует подпись ячейки бланка для сопоставления.
 */
export function normalizePositionProfileBlankLabel(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/«|»|"/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Разбивает список категорий из ячейки бланка.
 */
export function parsePositionProfileCategoryList(raw: string): string[] {
  return raw
    .split(/[\n,;/]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export type ParsedStopFromBlank = PositionStopFactorV2;