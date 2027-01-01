package com.dvsstudio.studioforge.contracts

/** Character rig manifest (SPEC section 1, :core:contracts). Field names match the saved JSON. */
data class CharacterRigManifest(
    val name: String,
    val fps: Int,
    val bones: List<String>,
    val headSockets: List<String> = emptyList(),
)

/** One licence entry from the build-time licenses.lock.json. */
data class LicenseEntry(val name: String, val license: String, val tier: LicenseTier)

enum class LicenseTier { TIER1_PERMISSIVE, TIER2_CONDITIONAL_WEIGHTS, BLOCKED }

/** GPL is never allowed in the binary (SPEC Part B). */
fun LicenseEntry.isAllowedInBinary(): Boolean = tier != LicenseTier.BLOCKED && !license.contains("GPL", ignoreCase = true)
