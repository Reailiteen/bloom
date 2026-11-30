package expo.modules.bloomblocking

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BreakPolicyTest {
  @Test fun clampsBreakDurationToOneThroughFifteenMinutes() {
    assertEquals(1, BreakPolicy.clampMinutes(0))
    assertEquals(1, BreakPolicy.clampMinutes(-10))
    assertEquals(1, BreakPolicy.clampMinutes(1))
    assertEquals(7, BreakPolicy.clampMinutes(7))
    assertEquals(15, BreakPolicy.clampMinutes(15))
    assertEquals(15, BreakPolicy.clampMinutes(60))
  }

  @Test fun verifiesBootCountAccountAndExpiryForBreakRemaining() {
    assertEquals(
      120_000L,
      BreakPolicy.remainingMillis(
        deadlineElapsed = 220_000L,
        recordedBoot = 4,
        currentBoot = 4,
        nowElapsed = 100_000L,
        breakAccount = "acc-1",
        currentAccount = "acc-1",
      ),
    )
    assertEquals(
      0L,
      BreakPolicy.remainingMillis(
        deadlineElapsed = 220_000L,
        recordedBoot = 4,
        currentBoot = 5,
        nowElapsed = 100_000L,
        breakAccount = "acc-1",
        currentAccount = "acc-1",
      ),
    )
    assertEquals(
      0L,
      BreakPolicy.remainingMillis(
        deadlineElapsed = 220_000L,
        recordedBoot = 4,
        currentBoot = 4,
        nowElapsed = 100_000L,
        breakAccount = "acc-1",
        currentAccount = "acc-2",
      ),
    )
    assertEquals(
      0L,
      BreakPolicy.remainingMillis(
        deadlineElapsed = 100_000L,
        recordedBoot = 4,
        currentBoot = 4,
        nowElapsed = 100_000L,
        breakAccount = "acc-1",
        currentAccount = "acc-1",
      ),
    )
  }

  @Test fun blocksBreakOfferForChildProfilesAndGuardianTargets() {
    assertTrue(BreakPolicy.canOfferBreak(enabled = true, isChildProfile = false, hasGuardianBlock = false, breakRemainingMillis = 0L))
    assertFalse(BreakPolicy.canOfferBreak(enabled = false, isChildProfile = false, hasGuardianBlock = false, breakRemainingMillis = 0L))
    assertFalse(BreakPolicy.canOfferBreak(enabled = true, isChildProfile = true, hasGuardianBlock = false, breakRemainingMillis = 0L))
    assertFalse(BreakPolicy.canOfferBreak(enabled = true, isChildProfile = false, hasGuardianBlock = true, breakRemainingMillis = 0L))
    assertFalse(BreakPolicy.canOfferBreak(enabled = true, isChildProfile = false, hasGuardianBlock = false, breakRemainingMillis = 5_000L))
  }
}
