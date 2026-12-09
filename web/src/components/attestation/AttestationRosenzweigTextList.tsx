"use client";

import React from "react";

import type { RosenzweigSituation } from "@/lib/attestation/attestationQuestions";
import {
  questionCardSurfaceClass,
  stepInputClass,
  stepQuestionTitleClass,
} from "@/lib/stepPageTheme";
import {
  clampTextToLimit,
  TEXT_LIMIT_LONG,
  TEXT_LIMIT_MEDIUM,
} from "@/lib/validation/textLimits";

export type AttestationRosenzweigTextListProps = {
  situations: ReadonlyArray<RosenzweigSituation>;
  answers: Readonly<Record<string, string | null>>;
  onAnswer: (questionId: string, value: string) => void;
};

/**
 * Ситуации Розенцвейга: свободный текст ответа.
 */
export function AttestationRosenzweigTextList({
  situations,
  answers,
  onAnswer,
}: AttestationRosenzweigTextListProps): React.ReactElement {
  return (
    <ol className="space-y-3" type="1">
      {situations.map((situation, index) => (
        <li
          key={situation.id}
          className={`${questionCardSurfaceClass} px-5 py-4 sm:px-6 sm:py-5`}
        >
          <p className={`${stepQuestionTitleClass} mb-3`}>
            <span className="mr-2 text-[#00B596]">{`${String(index + 1)}.`}</span>
            {situation.text}
          </p>
          <textarea
            value={answers[situation.id] ?? ""}
            maxLength={TEXT_LIMIT_LONG}
            onChange={(event) =>
              onAnswer(
                situation.id,
                clampTextToLimit(event.target.value, TEXT_LIMIT_LONG)
              )
            }
            rows={4}
            className={`${stepInputClass} min-h-[100px] w-full resize-y`}
            placeholder="Опишите ваши действия и слова…"
          />
          {TEXT_LIMIT_LONG >= TEXT_LIMIT_MEDIUM ? (
            <p className="mt-1 text-right text-xs text-[#8A8A8A]">
              {(answers[situation.id] ?? "").length} / {TEXT_LIMIT_LONG}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
