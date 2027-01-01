package com.dvsstudio.studioforge.stage

/**
 * Budget Profile for API 24-28 and low-RAM devices (SPEC Part B and C).
 * Optional effects are off by default on the budget profile.
 */
data class BudgetProfile(
    val maxTextureSize: Int,
    val allowGroupFbo: Boolean,
    val allowVectorRoughing: Boolean,
    val allowExtrusionLook: Boolean,
) {
    companion object {
        val BUDGET = BudgetProfile(maxTextureSize = 2048, allowGroupFbo = false, allowVectorRoughing = false, allowExtrusionLook = false)
        val STANDARD = BudgetProfile(maxTextureSize = 4096, allowGroupFbo = true, allowVectorRoughing = true, allowExtrusionLook = false)

        /** Extrusion is never allowed: CARD_STAGE_25D must stay flat 2D (SPEC Part A, item 4). */
        fun forSdk(sdk: Int, lowRam: Boolean): BudgetProfile = if (sdk <= 28 || lowRam) BUDGET else STANDARD
    }
}
