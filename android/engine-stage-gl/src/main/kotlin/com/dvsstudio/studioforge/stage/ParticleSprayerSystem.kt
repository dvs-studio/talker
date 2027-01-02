package com.dvsstudio.studioforge.stage

import com.dvsstudio.studioforge.contracts.ParticleSprayerConfig
import com.dvsstudio.studioforge.contracts.SprayerMode

/**
 * Zero-allocation flat FloatArray particle pool for `PARTICLE_SPRAYER` (M6).
 *
 * Supports `RAIN` and `SPRAYER` modes (e.g. fireflies, butterflies via image
 * sequence index) and caps the active count to [BudgetProfile].
 */
class ParticleSprayerSystem(
    val config: ParticleSprayerConfig,
    profile: BudgetProfile,
) {
    val capacity: Int = config.maxInstances.coerceAtMost(maxInstancesFor(profile))

    val px = FloatArray(capacity)
    val py = FloatArray(capacity)
    val vx = FloatArray(capacity)
    val vy = FloatArray(capacity)
    val life = FloatArray(capacity)
    val maxLife = FloatArray(capacity)
    val frameIndex = IntArray(capacity)

    private var rngState: Long = config.seed

    init {
        for (i in 0 until capacity) {
            respawn(i, preWarm = true)
        }
    }

    /** Advances every particle in place with zero heap allocations. */
    fun step(dtSec: Float) {
        val dt = dtSec.coerceIn(0f, 0.1f)
        for (i in 0 until capacity) {
            px[i] += vx[i] * dt
            py[i] += vy[i] * dt
            life[i] += dt
            if (config.sequenceFrames > 1) {
                val f = (life[i] * config.sequenceFps).toInt()
                frameIndex[i] = f % config.sequenceFrames
            }
            if (life[i] >= maxLife[i]) {
                respawn(i, preWarm = false)
            }
        }
    }

    /** Writes active particles into [batch] as flat 2D quads (no allocation). */
    fun submitToBatch(batch: QuadBatch) {
        val s = config.sizePx
        for (i in 0 until capacity) {
            batch.pushQuad(px[i], py[i], s, s, 0f, 0f, 0f, 1f, 1f)
        }
    }

    private fun respawn(i: Int, preWarm: Boolean) {
        val rx = nextFloat() * 2f - 1f
        val ry = nextFloat() * 2f - 1f
        px[i] = config.emitterX + rx * config.spreadX * 0.5f
        py[i] = if (config.mode == SprayerMode.RAIN) {
            config.emitterY + (if (preWarm) ry else 1f) * config.spreadY * 0.5f
        } else {
            config.emitterY + ry * config.spreadY * 0.5f
        }

        if (config.mode == SprayerMode.RAIN) {
            vx[i] = config.speedX + (nextFloat() - 0.5f) * 20f
            vy[i] = config.speedY - nextFloat() * 60f
        } else {
            // Gentle firefly / sprayer drift
            vx[i] = config.speedX + (nextFloat() - 0.5f) * 48f
            vy[i] = config.speedY + (nextFloat() - 0.5f) * 48f
        }

        val ml = 1.5f + nextFloat() * 2.5f
        maxLife[i] = ml
        life[i] = if (preWarm) nextFloat() * ml else 0f
        frameIndex[i] = if (config.sequenceFrames > 1) (nextFloat() * config.sequenceFrames).toInt() else 0
    }

    private fun nextFloat(): Float {
        rngState += -0x61c8864680b583ebL
        var z = rngState
        z = (z xor (z ushr 30)) * -0x40a7b892e31b1a47L
        z = (z xor (z ushr 27)) * -0x6b2fb644ecceee15L
        val bits = ((z xor (z ushr 31)) ushr 40).toInt()
        return bits / 16777216f
    }

    companion object {
        const val BUDGET_MAX_PARTICLES = 256
        const val STANDARD_MAX_PARTICLES = 1024

        fun maxInstancesFor(profile: BudgetProfile): Int =
            if (profile.maxTextureSize <= BudgetProfile.BUDGET.maxTextureSize) {
                BUDGET_MAX_PARTICLES
            } else {
                STANDARD_MAX_PARTICLES
            }
    }
}
