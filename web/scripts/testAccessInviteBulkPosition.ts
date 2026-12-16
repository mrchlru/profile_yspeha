/**
 * Массовые приглашения с должностью: ограничения и поддержка testKind.
 */
import assert from "node:assert/strict";

import { TEST_KIND_AUDIT_MIDDLE, TEST_KIND_BURNOUT } from "../src/lib/access/testKinds";
import { testKindSupportsPositionProfile } from "../src/lib/positionProfiles/testKindSupportsPositionProfile";

assert.equal(testKindSupportsPositionProfile(TEST_KIND_AUDIT_MIDDLE), true);
assert.equal(testKindSupportsPositionProfile(TEST_KIND_BURNOUT), false);

console.log("testAccessInviteBulkPosition: OK");
