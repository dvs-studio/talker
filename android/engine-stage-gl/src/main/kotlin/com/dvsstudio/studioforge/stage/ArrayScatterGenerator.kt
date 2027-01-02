package com.dvsstudio.studioforge.stage

import com.dvsstudio.studioforge.contracts.ArrayScatterConfig
import com.dvsstudio.studioforge.contracts.ScatterMode
import kotlin.math.ceil
import kotlin.math.sqrt

/** One placed scatter instance generated deterministically from a `Long` seed. */
data class ScatterInstance(
    val x: Float,
    val y: Float,
    val z: Float,
    val width: Float,
    val height: Float,
    val rotationDeg: Float,
)

/**
 * Deterministic `ARRAY_SCATTER` generator (M6, SPEC Part C section 2 & 3).
 *
 * Uses a self-contained SplitMix64 PRNG so identical seeds produce identical
 * layouts across Android devices and future desktop ports.
 */
object ArrayScatterGenerator {

    fun generate(config: ArrayScatterConfig): List<ScatterInstance> {
        if (config.count == 0) return emptyList()
        val rng = SplitMix64(config.seed)
        val placed = ArrayList<ScatterInstance>(config.count)

        when (config.mode) {
            ScatterMode.UNIFORM -> generateUniform(config, rng, placed)
            ScatterMode.RANDOMIZED -> generateRandomized(config, rng, placed)
        }
        placed.sortBy { it.z }
        return placed
    }

    private fun generateUniform(
        cfg: ArrayScatterConfig,
        rng: SplitMix64,
        out: MutableList<ScatterInstance>,
    ) {
        val cols = ceil(sqrt(cfg.count.toDouble())).toInt().coerceAtLeast(1)
        val rows = ceil(cfg.count.toDouble() / cols.toDouble()).toInt().coerceAtLeast(1)
        val spanX = cfg.maxX - cfg.minX
        val spanY = cfg.maxY - cfg.minY
        val spanZ = cfg.maxZ - cfg.minZ

        for (idx in 0 until cfg.count) {
            val c = idx % cols
            val r = idx / cols
            val tx = if (cols == 1) 0.5f else c.toFloat() / (cols - 1).toFloat()
            val ty = if (rows == 1) 0.5f else r.toFloat() / (rows - 1).toFloat()
            val tz = if (cfg.count == 1) 0.5f else idx.toFloat() / (cfg.count - 1).toFloat()
            val scale = lerp(cfg.minScale, cfg.maxScale, rng.nextFloat())
            val rot = (rng.nextFloat() * 2f - 1f) * cfg.maxRotationDeg
            out.add(
                ScatterInstance(
                    x = cfg.minX + spanX * tx,
                    y = cfg.minY + spanY * ty,
                    z = cfg.minZ + spanZ * tz,
                    width = cfg.itemWidth * scale,
                    height = cfg.itemHeight * scale,
                    rotationDeg = rot,
                )
            )
        }
    }

    private fun generateRandomized(
        cfg: ArrayScatterConfig,
        rng: SplitMix64,
        out: MutableList<ScatterInstance>,
    ) {
        val maxAttemptsPerItem = 24
        for (idx in 0 until cfg.count) {
            var accepted: ScatterInstance? = null
            val tries = if (cfg.antiOverlap) maxAttemptsPerItem else 1
            for (attempt in 0 until tries) {
                val scale = lerp(cfg.minScale, cfg.maxScale, rng.nextFloat())
                val w = cfg.itemWidth * scale
                val h = cfg.itemHeight * scale
                val x = lerp(cfg.minX, cfg.maxX, rng.nextFloat())
                val y = lerp(cfg.minY, cfg.maxY, rng.nextFloat())
                val z = lerp(cfg.minZ, cfg.maxZ, rng.nextFloat())
                val rot = (rng.nextFloat() * 2f - 1f) * cfg.maxRotationDeg
                val candidate = ScatterInstance(x, y, z, w, h, rot)
                if (!cfg.antiOverlap || !overlapsAny(candidate, out)) {
                    accepted = candidate
                    break
                }
            }
            if (accepted != null) {
                out.add(accepted)
            }
        }
    }

    private fun overlapsAny(a: ScatterInstance, existing: List<ScatterInstance>): Boolean {
        val ahw = a.width * 0.5f
        val ahh = a.height * 0.5f
        for (i in existing.indices) {
            val b = existing[i]
            val dx = kotlin.math.abs(a.x - b.x)
            val dy = kotlin.math.abs(a.y - b.y)
            if (dx < ahw + b.width * 0.5f && dy < ahh + b.height * 0.5f) {
                return true
            }
        }
        return false
    }

    private fun lerp(a: Float, b: Float, t: Float): Float = a + (b - a) * t

    /** Deterministic 64-bit SplitMix PRNG with identical output across platforms. */
    private class SplitMix64(seed: Long) {
        private var state = seed

        fun nextLong(): Long {
            state += -0x61c8864680b583ebL
            var z = state
            z = (z xor (z ushr 30)) * -0x40a7b892e31b1a47L
            z = (z xor (z ushr 27)) * -0x6b2fb644ecceee15L
            return z xor (z ushr 31)
        }

        fun nextFloat(): Float {
            val bits = (nextLong() ushr 40).toInt()
            return bits / 16777216f
        }
    }
}
