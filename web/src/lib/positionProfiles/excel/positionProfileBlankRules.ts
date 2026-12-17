import type {
  PositionProfileFormBlock,
  PositionRequirementV2,
} from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

/** Колонки шаблона (от A = 0) — только для выгрузки; импорт ищет по подписям. */
export const POSITION_PROFILE_LABEL_COLS = [2, 20] as const;
export const POSITION_PROFILE_VALUE_COL = { 2: 15, 20: 34 } as const;
export const POSITION_PROFILE_NOTE_COL = 20;
export const POSITION_PROFILE_TITLE_ROW = 1;
export const POSITION_PROFILE_TITLE_COL = 14;

export type PositionProfileBlankFormRule = {
  test: (label: string) => boolean;
  field: keyof PositionProfileFormBlock;
  title: string;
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
  /** Поле формы для пояснения, которое в бланке стоит правее порога. */
  noteField?: keyof PositionProfileFormBlock;
};

/** Подписи приходят уже без кавычек — см. normalizePositionProfileBlankLabel. */
function _isProfSbLabel(label: string): boolean {
  return label.includes("проф сб") && !label.includes("iq");
}

/** В фирменном бланке опечатка «конликтной», поэтому принимаем оба написания. */
function _isConflictLabel(label: string): boolean {
  return /кон(ф)?ликт/.test(label);
}

/** Подписи бланка → поля формы (ТЗ 2.5.3). */
export const POSITION_PROFILE_FORM_RULES: ReadonlyArray<PositionProfileBlankFormRule> = [
  { test: (l) => l.includes("возрастные ограничения"), field: "age", title: "Возраст" },
  { test: (l) => l === "пол" || l.startsWith("пол "), field: "sex", title: "Пол" },
  { test: (l) => l.includes("семейное положение"), field: "marital_status", title: "Семейное положение" },
  { test: (l) => l.includes("профильное образование"), field: "education", title: "Образование" },
  { test: (l) => l.startsWith("опыт работы"), field: "experience", title: "Опыт работы" },
  { test: (l) => l.includes("отношение к подсистеме"), field: "subsystem", title: "Подсистема" },
  { test: (l) => l.includes("непосредственный руководитель"), field: "manager", title: "Руководитель" },
  { test: (l) => l.startsWith("подчиненные"), field: "subordinates", title: "Подчинённые" },
  {
    test: (l) => l.includes("осуществлять взимодействи") || l.includes("взаимодействи"),
    field: "interactions", title: "Взаимодействие с подразделениями",
  },
  { test: (l) => l.includes("характер работы"), field: "work_character", title: "Характер труда" },
  { test: (l) => l.includes("ключевые компетенции"), field: "competencies", title: "Ключевые компетенции и цели" },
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
      label: "Интеллект",
      evidence: "cfit.iq",
      op: "raw_gte",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("коммуникативных способностей"),
      id: "r_kos_comm",
      label: "Коммуникативные способности",
      evidence: "kos.communication",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("организаторских способностей"),
      id: "r_kos_org",
      label: "Организаторские способности",
      evidence: "kos.organization",
      op: "raw_gte",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("психоэмоционального истощения"),
      id: "r_pi",
      label: "Психоэмоциональное истощение",
      evidence: "rukavishnikov.PI",
      op: "raw_lte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("личностного") && l.includes("отдаления"),
      id: "r_lo",
      label: "Личностное отдаление",
      evidence: "rukavishnikov.LO",
      op: "raw_lte",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("профессиональной мотивации"),
      id: "r_pm",
      label: "Профессиональная мотивация",
      evidence: "rukavishnikov.PM",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("желательный") && l.includes("герчикова"),
      id: "r_gerch_in",
      label: "Желательный тип трудовой мотивации",
      evidence: "gerchikov.primary",
      op: "in",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("недопустимый") && l.includes("герчикова"),
      id: "r_gerch_not_in",
      label: "Недопустимый тип трудовой мотивации",
      evidence: "gerchikov.primary",
      op: "not_in",
      type: "must",
      weight: 3,
      isStopFactor: true,
    },
    {
      test: (l) => l.includes("желательные типы поведения") && _isConflictLabel(l),
      id: "r_thomas_in",
      label: "Желательное поведение в конфликте",
      evidence: "thomas.dominant",
      op: "in",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("недопустимые типы поведения") && _isConflictLabel(l),
      id: "r_thomas_not_in",
      label: "Недопустимое поведение в конфликте",
      evidence: "thomas.dominant",
      op: "not_in",
      type: "must",
      weight: 3,
    },
    {
      test: (l) => l.includes("кейрси"),
      id: "r_keirsey",
      label: "Предпочтительный тип личности",
      evidence: "keirsey.type",
      op: "in",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => _isProfSbLabel(l) && l.includes("опыт"),
      id: "r_profsb_exp",
      noteField: "profsb_experience_note",
      label: "Биографическая оценка: опыт",
      evidence: "profsb.experience",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => _isProfSbLabel(l) && l.includes("окружение"),
      id: "r_profsb_env",
      noteField: "profsb_environment_note",
      label: "Биографическая оценка: окружение",
      evidence: "profsb.environment",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => _isProfSbLabel(l) && l.includes("образование"),
      id: "r_profsb_edu",
      noteField: "profsb_education_note",
      label: "Биографическая оценка: образование",
      evidence: "profsb.education",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) =>
        _isProfSbLabel(l) &&
        !l.includes("опыт") &&
        !l.includes("окружение") &&
        !l.includes("образование"),
      id: "r_profsb_total",
      label: "Биографическая оценка: общая",
      evidence: "profsb.total",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("iq") && l.includes("проф сб"),
      id: "r_iq_profsb",
      label: "Интеллект и биографическая оценка, суммарно",
      evidence: "derived.iq_plus_profsb",
      op: "raw_gte",
      type: "desired",
      weight: 2,
    },
    {
      test: (l) => l.includes("логическим тестам"),
      id: "r_logic_sum",
      label: "Логическое мышление",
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
    .replace(/[«»"“”„]/g, "")
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е");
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

/** Подпись блока «Ключевые компетенции», после которого идёт свободный текст. */
export function isPositionProfileSectionEnd(label: string): boolean {
  return label.startsWith("дополнительные требования") && label.length <= 60;
}

/** Образцы пояснений из пустого бланка: это не данные должности. */
const TEMPLATE_NOTE_SAMPLES: ReadonlyArray<string> = [
  "директором по персоналу не менее 5 лет",
  "женщина/мужчина, замужем/женат",
];
/** Этот образец HR обычно оставляет как есть, поэтому при заполненном пороге он считается данными. */
const TEMPLATE_EDUCATION_NOTE = "специализированное высшее образование; прохождение курсов";

export function isPositionProfileTemplateNote(text: string, hasThreshold: boolean): boolean {
  const label = normalizePositionProfileBlankLabel(text);
  return (
    TEMPLATE_NOTE_SAMPLES.some((sample) => label.startsWith(sample)) ||
    (!hasThreshold && label.startsWith(TEMPLATE_EDUCATION_NOTE))
  );
}
