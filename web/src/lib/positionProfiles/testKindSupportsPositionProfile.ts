import {
  TEST_KIND_ATTESTATION,
  TEST_KIND_AUDIT_MIDDLE,
  TEST_KIND_AUDIT_SENIOR,
  TEST_KIND_SCREENING,
  type TestKind,
} from "@/lib/access/testKinds";

const TEST_KINDS_WITH_POSITION_PROFILE: ReadonlySet<TestKind> = new Set([
  TEST_KIND_SCREENING,
  TEST_KIND_AUDIT_MIDDLE,
  TEST_KIND_AUDIT_SENIOR,
  TEST_KIND_ATTESTATION,
]);

/**
 * Показывать выбор должности при создании приглашения (ТЗ этап 3).
 */
export function testKindSupportsPositionProfile(testKind: TestKind): boolean {
  return TEST_KINDS_WITH_POSITION_PROFILE.has(testKind);
}