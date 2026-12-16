# Эталон position-fit (ТЗ: сценарии 1 и 6)

- `answers_reference.json` — экспорт ответов аудита без ФИО (Тестов Тест).
- `scorecards_reference.json` — 13 ScoreCard, построенных кодом из ответов.
- `profile_manager_reference_v2.json` — 15 требований профиля «Управляющий» (v2).

Пересборка из исходного JSON (локально):

```bash
npx tsx scripts/buildPositionFitReferenceFixtures.ts
npx tsx scripts/calibratePositionFitReference.ts
```

Тесты:

```bash
npm run test:position-fit
npm run test:position-fit-reference
```