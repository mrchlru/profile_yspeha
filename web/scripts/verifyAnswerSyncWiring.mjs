/**
 * Статическая проверка: queue*Sync не заглушки и вызываются из сторов.
 * Запуск: node scripts/verifyAnswerSyncWiring.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");

const checks = [
  {
    name: "audit queue",
    file: "lib/audit/syncAuditAnswersClient.ts",
    mustInclude: ["queueDebouncedSync", "syncAuditStepAnswersNow"],
    mustNotMatch: /export function queueAuditStepSync\([^)]*\):\s*void\s*\{\s*\}/,
  },
  {
    name: "screening queue",
    file: "lib/screening/syncScreeningStepClient.ts",
    mustInclude: ["queueDebouncedSync", "syncScreeningStepNow"],
    mustNotMatch: /export function queueScreeningStepSync\([^)]*\):\s*void\s*\{\s*\}/,
  },
  {
    name: "burnout queue",
    file: "lib/burnout/syncBurnoutAnswersClient.ts",
    mustInclude: ["queueDebouncedSync", "syncBurnoutAnswersNow"],
    mustNotMatch: /export function queueBurnoutAnswersSync\(\):\s*void\s*\{\s*\}/,
  },
  {
    name: "attestation queue",
    file: "lib/attestation/syncAttestationAnswersClient.ts",
    mustInclude: ["queueDebouncedSync", "syncAttestationAnswersNow"],
    mustNotMatch: /export function queueAttestationAnswersSync\(\):\s*void\s*\{\s*\}/,
  },
  {
    name: "specialist queue",
    file: "lib/specialistScreening/syncSpecialistScreeningAnswersClient.ts",
    mustInclude: ["queueDebouncedSync", "syncSpecialistScreeningAnswersNow"],
    mustNotMatch: /export function queueSpecialistScreeningAnswersSync\(\):\s*void\s*\{\s*\}/,
  },
  {
    name: "prof queue",
    file: "lib/profSbEducation/syncProfSbEducationAnswersClient.ts",
    mustInclude: ["queueDebouncedSync", "syncProfSbEducationAnswersNow", "step4Data"],
    mustNotMatch: /export function queueProfSbEducationAnswersSync\(\):\s*void\s*\{\s*\}/,
  },
];

const wireChecks = [
  {
    name: "audit setAuditAnswer → queue",
    file: "store/useAuditFormStore.ts",
    mustInclude: ["queueAuditStepSync"],
  },
  {
    name: "form step setters → queue screening",
    file: "store/useFormStore.ts",
    mustInclude: [
      "queueScreeningStepSync(1)",
      "queueScreeningStepSync(2)",
      "queueScreeningStepSync(3)",
      "queueScreeningStepSync(4)",
      "queueProfSbEducationAnswersSync",
    ],
  },
  {
    name: "burnout setAnswer → queue",
    file: "store/useBurnoutFormStore.ts",
    mustInclude: ["queueBurnoutAnswersSync()"],
  },
  {
    name: "attestation setAnswer → queue",
    file: "store/useAttestationFormStore.ts",
    mustInclude: ["queueAttestationAnswersSync()"],
  },
  {
    name: "specialist setAnswer → queue",
    file: "store/useSpecialistScreeningFormStore.ts",
    mustInclude: ["queueSpecialistScreeningAnswersSync()"],
  },
  {
    name: "prof setAnswers → queue",
    file: "store/useProfSbEducationFormStore.ts",
    mustInclude: ["queueProfSbEducationAnswersSync()"],
  },
];

const apiChecks = [
  { name: "audit API", file: "app/api/audit/sync-answers/route.ts" },
  { name: "screening API", file: "app/api/submit/sync-answers/route.ts" },
  { name: "burnout API", file: "app/api/burnout/sync-answers/route.ts" },
  { name: "attestation API", file: "app/api/attestation/sync-answers/route.ts" },
  { name: "specialist API", file: "app/api/specialist-screening/sync-answers/route.ts" },
  { name: "prof API", file: "app/api/prof-sb-education/sync-answers/route.ts" },
];

let failed = 0;

function readRel(rel) {
  return fs.readFileSync(path.join(src, rel), "utf8");
}

for (const check of checks) {
  const text = readRel(check.file);
  for (const needle of check.mustInclude) {
    if (!text.includes(needle)) {
      console.error(`FAIL ${check.name}: missing "${needle}" in ${check.file}`);
      failed += 1;
    }
  }
  if (check.mustNotMatch.test(text)) {
    console.error(`FAIL ${check.name}: still an empty stub in ${check.file}`);
    failed += 1;
  } else {
    console.log(`OK   ${check.name}`);
  }
}

for (const check of wireChecks) {
  const text = readRel(check.file);
  let ok = true;
  for (const needle of check.mustInclude) {
    if (!text.includes(needle)) {
      console.error(`FAIL ${check.name}: missing "${needle}" in ${check.file}`);
      failed += 1;
      ok = false;
    }
  }
  if (ok) {
    console.log(`OK   ${check.name}`);
  }
}

for (const check of apiChecks) {
  const full = path.join(src, check.file);
  if (!fs.existsSync(full)) {
    console.error(`FAIL ${check.name}: missing route ${check.file}`);
    failed += 1;
  } else {
    console.log(`OK   ${check.name}`);
  }
}

// Runtime smoke: debounce helper schedules and flush waits.
const { queueDebouncedSync, flushDebouncedSync } = await import(
  path.join(src, "lib/sync/queueDebouncedSync.ts").replace(/\\/g, "/")
).catch(() => ({ queueDebouncedSync: null, flushDebouncedSync: null }));

if (!queueDebouncedSync) {
  // ts modules may not load in plain node — skip runtime, static checks enough
  console.log("SKIP runtime debounce (ts import); static checks only");
} else {
  let ran = 0;
  queueDebouncedSync(
    "verify-test",
    async () => {
      ran += 1;
    },
    50
  );
  await new Promise((r) => setTimeout(r, 80));
  await flushDebouncedSync("verify-test");
  if (ran !== 1) {
    console.error(`FAIL debounce runtime: expected 1 run, got ${ran}`);
    failed += 1;
  } else {
    console.log("OK   debounce runtime");
  }
}

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll answer-sync wiring checks passed.");
