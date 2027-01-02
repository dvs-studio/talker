package com.dvsstudio.studioforge.audio

/**
 * Non-destructive Audio Mix Drawer clip model (SPEC Part C section 1, M5).
 * DAW-lite only: supports **Split**, **Fade** (in/out), and **Volume**. No VST/MIDI.
 */
data class AudioClip(
    val id: String,
    val sourcePath: String,
    val startSec: Double,
    val durationSec: Double,
    val sourceOffsetSec: Double = 0.0,
    val volume: Float = 1f,
    val fadeInSec: Double = 0.0,
    val fadeOutSec: Double = 0.0,
) {
    init {
        require(id.isNotBlank()) { "AudioClip.id must not be blank" }
        require(durationSec > 0.0) { "AudioClip.durationSec must be > 0" }
        require(volume.isFinite() && volume in 0f..2f) { "AudioClip.volume must be in [0, 2]" }
        require(fadeInSec >= 0.0 && fadeOutSec >= 0.0) { "Fade durations must be >= 0" }
    }

    val endSec: Double get() = startSec + durationSec

    /** Evaluates combined Volume + Fade envelope gain at timeline position [timeSec]. */
    fun gainAt(timeSec: Double): Float {
        if (timeSec < startSec || timeSec > endSec) return 0f
        val local = timeSec - startSec
        val remain = endSec - timeSec
        val inGain = if (fadeInSec > 0.0 && local < fadeInSec) (local / fadeInSec).toFloat() else 1f
        val outGain = if (fadeOutSec > 0.0 && remain < fadeOutSec) (remain / fadeOutSec).toFloat() else 1f
        return (volume * inGain * outGain).coerceIn(0f, 2f)
    }

    /** Splits this clip cleanly at timeline time [splitAtSec]. Returns null if outside clip bounds. */
    fun splitAt(splitAtSec: Double, rightId: String): Pair<AudioClip, AudioClip>? {
        val margin = 0.02
        if (splitAtSec <= startSec + margin || splitAtSec >= endSec - margin) return null
        val leftDur = splitAtSec - startSec
        val rightDur = endSec - splitAtSec
        val left = copy(
            durationSec = leftDur,
            fadeOutSec = minOf(fadeOutSec, leftDur * 0.5),
        )
        val right = copy(
            id = rightId,
            startSec = splitAtSec,
            durationSec = rightDur,
            sourceOffsetSec = sourceOffsetSec + leftDur,
            fadeInSec = minOf(fadeInSec, rightDur * 0.5),
        )
        return left to right
    }
}
