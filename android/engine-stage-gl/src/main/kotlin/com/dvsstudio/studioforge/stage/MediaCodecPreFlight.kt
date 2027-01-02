package com.dvsstudio.studioforge.stage

import android.media.MediaCodecList
import android.os.Build

/**
 * Pre-flight MediaCodec capability check for API 24-28 and low-RAM devices
 * (SPEC Part C section 3). Limits simultaneous hardware video decoders so
 * HEAD_SOCKET and VFX_CHROMA_LOOP never starve the tile GPU.
 */
object MediaCodecPreFlight {
    const val BUDGET_MAX_DECODERS = 2
    const val STANDARD_MAX_DECODERS = 4

    fun maxConcurrentVideoDecoders(profile: BudgetProfile): Int =
        if (profile.maxTextureSize <= BudgetProfile.BUDGET.maxTextureSize) {
            BUDGET_MAX_DECODERS
        } else {
            STANDARD_MAX_DECODERS
        }

    fun supportsMimeType(mimeType: String): Boolean {
        val list = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            MediaCodecList(MediaCodecList.REGULAR_CODECS)
        } else {
            MediaCodecList(MediaCodecList.ALL_CODECS)
        }
        return list.codecInfos.any { info ->
            !info.isEncoder && info.supportedTypes.any { it.equals(mimeType, ignoreCase = true) }
        }
    }
}
