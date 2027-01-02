package com.dvsstudio.studioforge.canvas

import android.graphics.Bitmap
import android.graphics.Color
import com.dvsstudio.studioforge.contracts.ProjectLimits
import kotlin.math.abs

/**
 * Alpha Choker helper clamped to `ProjectLimits.INK_OFFSET_MIN_PX..MAX` (`-20..+20 px`).
 *
 * The GPU path runs in `Shaders.ALPHA_CHOKER_FRAGMENT`; [applyCpuMatte] provides
 * a deterministic white-on-black matte export fallback matching Head Studio.
 */
object AlphaChoker {

    fun clampOffset(offsetPx: Int): Int =
        offsetPx.coerceIn(ProjectLimits.INK_OFFSET_MIN_PX, ProjectLimits.INK_OFFSET_MAX_PX)

    /**
     * Generates a white-on-black alpha matte bitmap from [source], optionally
     * expanding (`> 0`) or eroding (`< 0`) the alpha silhouette by [offsetPx].
     */
    fun buildWhiteOnBlackMatte(source: Bitmap, offsetPx: Int = 0): Bitmap {
        val w = source.width
        val h = source.height
        val srcPixels = IntArray(w * h)
        source.getPixels(srcPixels, 0, w, 0, 0, w, h)

        val alpha = IntArray(w * h) { Color.alpha(srcPixels[it]) }
        val clamped = clampOffset(offsetPx)
        val outAlpha = if (clamped == 0) {
            alpha
        } else {
            val radius = abs(clamped).coerceAtMost(ProjectLimits.INK_OFFSET_MAX_PX)
            val tmp = IntArray(w * h)
            val expand = clamped > 0
            // Separable horizontal pass
            for (y in 0 until h) {
                val row = y * w
                for (x in 0 until w) {
                    var best = alpha[row + x]
                    val x0 = (x - radius).coerceAtLeast(0)
                    val x1 = (x + radius).coerceAtMost(w - 1)
                    for (xx in x0..x1) {
                        val v = alpha[row + xx]
                        best = if (expand) maxOf(best, v) else minOf(best, v)
                    }
                    tmp[row + x] = best
                }
            }
            // Separable vertical pass
            val res = IntArray(w * h)
            for (y in 0 until h) {
                val y0 = (y - radius).coerceAtLeast(0)
                val y1 = (y + radius).coerceAtMost(h - 1)
                for (x in 0 until w) {
                    var best = tmp[y * w + x]
                    for (yy in y0..y1) {
                        val v = tmp[yy * w + x]
                        best = if (expand) maxOf(best, v) else minOf(best, v)
                    }
                    res[y * w + x] = best
                }
            }
            res
        }

        val mattePixels = IntArray(w * h) { idx ->
            val a = outAlpha[idx]
            Color.rgb(a, a, a)
        }
        return Bitmap.createBitmap(mattePixels, w, h, Bitmap.Config.ARGB_8888)
    }
}
