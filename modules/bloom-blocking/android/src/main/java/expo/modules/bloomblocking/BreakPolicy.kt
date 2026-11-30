package expo.modules.bloomblocking

/** Device-local voluntary 1–15 minute Focus break policy; never applies to parent-managed targets. */
internal object BreakPolicy {
  const val MIN_MINUTES = 1
  const val MAX_MINUTES = 15
  const val DEFAULT_MINUTES = 5

  fun clampMinutes(minutes: Int): Int = minutes.coerceIn(MIN_MINUTES, MAX_MINUTES)

  fun remainingMillis(
    deadlineElapsed: Long,
    recordedBoot: Int,
    currentBoot: Int,
    nowElapsed: Long,
    breakAccount: String?,
    currentAccount: String?,
  ): Long {
    if (deadlineElapsed <= 0L || recordedBoot < 0 || recordedBoot != currentBoot) return 0L
    if (!CreditDeadline.accountMatches(breakAccount, currentAccount)) return 0L
    return (deadlineElapsed - nowElapsed).coerceAtLeast(0L)
  }

  fun canOfferBreak(
    enabled: Boolean,
    isChildProfile: Boolean,
    hasGuardianBlock: Boolean,
    breakRemainingMillis: Long,
  ): Boolean = enabled && !isChildProfile && !hasGuardianBlock && breakRemainingMillis <= 0L
}
