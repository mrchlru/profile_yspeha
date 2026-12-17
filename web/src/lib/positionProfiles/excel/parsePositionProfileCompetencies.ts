import type { PositionDutyGroup } from "@/lib/employeeAssessmentReport/positionProfiles/positionProfileTypes";

export type ParsedPositionCompetencies = {
  goal: string;
  dutyGroups: PositionDutyGroup[];
};

type Section = "goal" | "duties" | "other";

const DEFAULT_GROUP_TITLE = "Функциональные обязанности";
const MAX_INLINE_TITLE = 60;
const MAX_GOAL = 500;

/**
 * Делит блок «Ключевые компетенции и цели» на цель и группы обязанностей.
 * Знания, навыки и личные качества обязанностями не считаются и остаются в тексте блока.
 */
export function parsePositionProfileCompetencies(text: string): ParsedPositionCompetencies {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const hasDutyHeading = lines.some((line) => _sectionOf(line) === "duties");
  let section: Section = hasDutyHeading ? "other" : "duties";

  const goalLines: string[] = [];
  const groups: Array<{ title: string; items: string[] }> = [];
  const loose: string[] = [];
  let current: { title: string; items: string[] } | null = null;

  for (const line of lines) {
    const heading = _sectionOf(line);
    if (heading) {
      section = heading;
      current = null;
      const tail = line.slice(line.indexOf(":") + 1).trim();
      if (tail && heading === "goal") {
        goalLines.push(tail);
      } else if (tail && heading === "duties") {
        loose.push(_clean(tail));
      }
      continue;
    }
    if (section === "goal") {
      goalLines.push(_clean(line));
      continue;
    }
    if (section !== "duties") {
      continue;
    }

    const isSubItem = /^[-–—]/.test(line);
    const body = _clean(line);
    if (!body) {
      continue;
    }
    if (isSubItem) {
      (current?.items ?? loose).push(body);
      continue;
    }
    const colon = body.indexOf(":");
    if (colon > 0 && colon <= MAX_INLINE_TITLE) {
      current = { title: body.slice(0, colon).trim(), items: _splitInline(body.slice(colon + 1)) };
      groups.push(current);
      continue;
    }
    current = null;
    loose.push(body);
  }

  const filled = groups.filter((group) => group.items.length > 0);
  if (loose.length > 0) {
    filled.push({
      title: filled.length > 0 ? "Прочие обязанности" : DEFAULT_GROUP_TITLE,
      items: loose,
    });
  }

  return {
    goal: goalLines.join(" ").trim().slice(0, MAX_GOAL),
    dutyGroups: filled.map((group, index) => ({ id: `d_${String(index + 1)}`, ...group })),
  };
}

function _sectionOf(line: string): Section | null {
  if (/^[•\-–—*]/.test(line)) {
    return null;
  }
  const colon = line.indexOf(":");
  const head = (colon >= 0 ? line.slice(0, colon) : line).trim().toLowerCase();
  if (head.length === 0 || head.length > MAX_INLINE_TITLE) {
    return null;
  }
  if (/^цел[ьи]( должности)?$/.test(head)) {
    return "goal";
  }
  if (/^((функциональные|должностные|основные) )?обязанности$/.test(head)) {
    return "duties";
  }
  if (
    /^(требуемые |необходимые |профессиональные )?(знания|навыки|умения)/.test(head) ||
    /^(личные|личностные|деловые) качества/.test(head) ||
    /^(специальные |дополнительные |специальные дополнительные )требования/.test(head)
  ) {
    return "other";
  }
  return null;
}

function _clean(line: string): string {
  return line
    .replace(/^[•\-–—*]+\s*/, "")
    .replace(/[;\s]+$/, "")
    .trim();
}

/** «Финансы: контроль касс; работа с терминалом» → отдельные пункты. */
function _splitInline(text: string): string[] {
  return text
    .split(";")
    .map((part) => part.trim().replace(/\.$/, ""))
    .filter((part) => part.length > 2);
}
