# ИИ-отчёт по оценке сотрудника (ТЗ Dec 2026)

Полное ТЗ: «ИИ-отчёт по оценке сотрудника» (docx). Ниже — карта кода и переключение LLM.

## Провайдер LLM

| Режим | Когда | Env |
|--------|--------|-----|
| **OpenAI (ChatGPT)** — по умолчанию | Сейчас в проде | `OPENAI_API_KEY`, `OPENAI_MODEL`, при необходимости relay |
| **OpenRouter (Claude)** — задел | Когда будет ключ и переключение | `OPENROUTER_API_KEY`, `EMPLOYEE_ASSESSMENT_LLM_PROVIDER=openrouter` |

Проверка (только главный админ): `GET/POST /api/admin/employee-assessment-llm/test`.

### Переменные OpenRouter

- `OPENROUTER_API_KEY` — ключ OpenRouter
- `OPENROUTER_BASE_URL` — по умолчанию `https://openrouter.ai/api`
- `OPENROUTER_HTTP_REFERER`, `OPENROUTER_APP_NAME` — опционально для статистики OpenRouter
- `EMPLOYEE_ASSESSMENT_LLM_PROVIDER` — `openai` (default) | `openrouter`
- `EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_OPUS` / `_A` — основной анализ (в ТЗ: Opus; slug в каталоге OpenRouter, например `anthropic/claude-opus-4.5`)
- `EMPLOYEE_ASSESSMENT_OPENROUTER_MODEL_C` / Sonnet — аудит согласованности (вызов C)

Если задан `openrouter`, но ключа нет — активным останется OpenAI.

### Модели вызовов A / B / C

- **A** — профиль (`analysis_a`)
- **B** — соответствие должности (`fit_b`)
- **C** — аудит согласованности (`consistency_c`)

Отдельные env: `EMPLOYEE_ASSESSMENT_OPENAI_MODEL_A` … `_C` или общий `EMPLOYEE_ASSESSMENT_OPENAI_MODEL`.

## Файлы в репозитории

| Область | Путь |
|---------|------|
| Конфиг провайдера | `src/lib/llm/employeeAssessmentLlmConfig.ts` |
| OpenRouter HTTP | `src/lib/llm/openRouterHttp.ts` |
| Единый вызов | `src/lib/llm/employeeAssessmentLlmCompletion.ts` |
| Вызов A | `src/lib/employeeAssessmentReport/generateEmployeeAssessmentAnalysisA.ts` |
| Промпт v1 | `src/lib/employeeAssessmentReport/prompts/report.system.v1.md` |
| ScoreCard / AiReport types | `src/lib/employeeAssessmentReport/types/*` |
| Статус этапов ТЗ | `src/lib/employeeAssessmentReport/employeeAssessmentReportPipeline.ts` |

## Этап 1 — ScoreCard (реализовано)

- **Реестр:** `src/lib/employeeAssessmentReport/scorecard/methodsRegistry.ts` (версия 1).
- **Сбор сессий:** audit + standalone burnout по `folderKey`, сортировка по дате.
- **API (главный админ):** `GET /api/admin/employee-assessment-report/scorecards?folderKey=...` → `{ current, history, all }`.
- **Исправление норм ПМ:** таблица 47–51 = «высокое» (было ошибочное 25–31).
- **Тесты:** `npm run test:scorecard-norms`.

Методики в ScoreCard сейчас: Рукавишников, Маслач (шаг 25 и отдельный burnout), КОС, Герчиков, Роттер, Шуберт, Томас–Килманн, тип А/Б. Остальные — в следующих итерациях реестра.

## Этап 3 — база знаний (реализовано)

- Файлы: `src/lib/employeeAssessmentReport/knowledge/methods/*.md` (8 методик).
- Подмешиваются в system prompt вызова A (`buildEmployeeAssessmentSystemPrompt`).
- Тест: `npm run test:method-knowledge`.
- Версия: `METHOD_KNOWLEDGE_VERSION = 1`.

## Этап 5 — валидатор и needs_review (реализовано)

- `validateAiReport` — zod, evidence, риски, конструкты vs матрица, `forbidden-terms.json`.
- Конвейер: A → validate (до 2 раз) → C (LLM + код) → повтор A → C → `status: ready | needs_review | failed`.
- **POST** `.../generate-ai` — поле `mode: lite` только A; по умолчанию `full`.
- Тесты: `npm run test:validate-ai-report`, `npm run test:construct-matrix`.

## Этап 6 — PDF (реализовано)

- **POST** `/api/admin/employee-assessment-report/pdf` при `verificationStatus: "ready"` и теле с `report` из generate-ai.
- Три audience: `hr_full`, `manager_brief`, `employee_feedback` (без архетипов/жёстких рисков).
- Светофор осей — код (`computeSummaryAxisTrafficLights`), не ИИ.

## Этап 4 — вызов A (реализовано)

- **POST** `/api/admin/employee-assessment-report/generate-ai`  
  Тело: `{ folderKey, reportAudience?, roleContext?, currentPosition?, useStrictSchema? }`.
- Ответ: `analysis` + `ai.report` + `validation` + метаданные LLM.
- В LLM уходят инициалы (`anonymizeDisplayNameForAi`), без ПДн.
- OpenAI: `json_schema` strict; OpenRouter: `json_object` fallback.
- Провайдер: `EMPLOYEE_ASSESSMENT_LLM_PROVIDER` / `OPENAI_API_KEY` / `OPENROUTER_API_KEY`.

## Этап 2 — правила и архетипы (реализовано)

- **Каталог рисков:** `rules/riskRulesCatalog.ts` (версия 1).
- **Архетипы:** `rules/archetypesCatalog.ts`.
- **Движок:** `evaluateRiskRules`, `evaluateArchetypes`, `detectAnswerQualityFlags`.
- **API:** `GET /api/admin/employee-assessment-report/analysis?folderKey=...` — добавляет `rule_flags`, `archetypes`, `quality_flags`, `missing_methods`.
- **Тесты:** `npm run test:rule-engine`.

## Этап 0 — срез текущего кода (кратко)

- **Скоринг ОД:** `computeAuditMethodologyScores.ts`, шаги в `auditSteps.ts` / `AUDIT_STEP_DEV_TITLES`.
- **Сбор отчёта после submit:** `runAuditSubmitReportPipeline.ts` → JSON в БД, PDF.
- **ИИ сейчас (OpenAI, не новый конвейер):** `auditConclusion.ts`, `generateOdReserve*Ai.ts`, `generateExecutiveManagerReportAi.ts` — тексты в `auditReport` / executive block, часто с шаблонами и без ScoreCard/валидации из ТЗ.
- **Динамика по папке:** частично через отдельные сессии (`burnout` vs step 25 audit); единого `history` в ИИ пока нет.
- **Следующий шаг по ТЗ:** `methods.registry` + ScoreCard[] + замена/параллель legacy-ИИ.

## Текущий конвейер ОД (legacy)

До нового отчёта ИИ уже используется в:

- `generateExecutiveManagerReportAi.ts` — отчёт собственнику
- `generateOdReserveManagerBriefConclusionAi.ts` — бриф руководителю
- `auditConclusion.ts` — HR synthesis по аудиту

Новый конвейер **не заменяет** их автоматически; миграция — по этапам 0–8 из ТЗ.

## Этапы ТЗ (кратко)

0. Аудит кода — карта шагов → методики  
1. `methods.registry`, ScoreCard, сессии по `folderKey`  
2. `risk-rules.json`, архетипы  
3. `knowledge/methods/*.md`  
4. Вызов A + JSON (этот слой)  
5. `validateAiReport`, needs_review  
6. Новый PDF  
7. Профили должностей, вызов B — **задел без данных** (`catalog.json` пустой)  
8. Калибровка — **конфиг v1** (`calibration/employeeAssessmentCalibrationConfig.ts`)  

## Этап 7 — задел (без профилей в проде)

- Типы: `positionProfiles/positionProfileTypes.ts`, каталог `positionProfiles/catalog.json` (пока `[]`).
- **GET** `.../position-profiles` → `{ ready, profiles: [{ id, title }] }`.
- **GET** `.../fit?folderKey=&profileId=` → при пустом каталоге `available: false`.
- Движок: `computePositionFitScore` (процент и вердикт считает код).
- Вызов B (LLM): `prepareEmployeeAssessmentFitB` — только обёртка, `llm_comment: null`.
- Тест: `npm run test:position-fit`.

Когда HR передаст JSON профилей — положить в `catalog.json` (или позже БД + админка).

## Этап 8 — калибровка (минимум)

- Версия порогов: `POSITION_FIT_VERDICT_THRESHOLDS`, `EMPLOYEE_ASSESSMENT_CALIBRATION`.
- После появления профилей и обратной связи — поднять версию и скорректировать пороги.

## UI (админка)

- Карточка папки сотрудника: блок «ИИ-отчёт по оценке» (`EmployeeAssessmentAiReportPanel`) — только главный админ.

## ПДн и OpenRouter

В API ИИ не передаются ФИО (в ТЗ — инициалы), пол, возраст, `accessInviteCode`. При включении OpenRouter учесть трансграничную передачу (ТЗ §11).