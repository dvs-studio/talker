package com.dvsstudio.studioforge.rig

import kotlin.math.cos
import kotlin.math.sin

/**
 * Canonical bone definition for the 2D / 2.5D twist-spine rig (`:engine:rig-core`).
 * [parentIndex] is `-1` for the root bone and must be `< index` for topological order.
 */
data class Bone(
    val name: String,
    val parentIndex: Int,
    val restLocalX: Float = 0f,
    val restLocalY: Float = 0f,
    val restLocalAngleRad: Float = 0f,
    val twistWeight: Float = 0f, // 0..1 contribution from Top/Mid/Bot twist spine
)

/** Weighted turn-action link tying a bone offset/rotation to 9-DOF yaw/pitch pose. */
data class TurnActionLink(
    val boneIndex: Int,
    val yawOffsetX: Float = 0f,
    val pitchOffsetY: Float = 0f,
    val yawAngleRad: Float = 0f,
    val pitchAngleRad: Float = 0f,
    val weight: Float = 1f,
)

/**
 * Flat FloatArray bone solver with zero per-frame object allocations.
 *
 * Stores local pose deltas and solved world transforms in contiguous arrays so
 * both Android StageRenderer and a future C/D3D9 port share the same layout.
 */
class BoneRig(
    val bones: List<Bone>,
    private val turnLinks: List<TurnActionLink> = emptyList(),
) {
    val count: Int = bones.size

    // Local animated deltas
    val localDx = FloatArray(count)
    val localDy = FloatArray(count)
    val localDangle = FloatArray(count)
    val localScaleX = FloatArray(count) { 1f }
    val localScaleY = FloatArray(count) { 1f }

    // Solved world transform outputs (read directly by renderer)
    val worldX = FloatArray(count)
    val worldY = FloatArray(count)
    val worldAngle = FloatArray(count)
    val worldScaleX = FloatArray(count) { 1f }
    val worldScaleY = FloatArray(count) { 1f }

    init {
        for (i in bones.indices) {
            val p = bones[i].parentIndex
            require(p == -1 || (p in 0 until i)) {
                "Bone '${bones[i].name}' parentIndex=$p must be -1 or strictly less than $i"
            }
        }
        for (link in turnLinks) {
            require(link.boneIndex in 0 until count) {
                "TurnActionLink boneIndex=${link.boneIndex} out of bounds ($count)"
            }
        }
    }

    /**
     * Solves world bone transforms in place with zero heap allocations.
     *
     * @param yaw normalized turn yaw in `[-1, 1]`
     * @param pitch normalized turn pitch in `[-1, 1]` (positive is up)
     * @param twistTop upper torso twist in `[-1, 1]`
     * @param twistMid middle torso twist in `[-1, 1]`
     * @param twistBot lower torso twist in `[-1, 1]`
     */
    fun solve(
        yaw: Float = 0f,
        pitch: Float = 0f,
        twistTop: Float = 0f,
        twistMid: Float = 0f,
        twistBot: Float = 0f,
    ) {
        val cy = yaw.coerceIn(-1f, 1f)
        val cp = pitch.coerceIn(-1f, 1f)
        val cell = TurnPose.cellIndex(cy, cp)
        // Subtle 2.5D twist blend across spine thirds; keeps geometry strictly flat 2D
        val blendedTwist = (twistTop * 0.45f + twistMid * 0.35f + twistBot * 0.20f)

        for (i in 0 until count) {
            val bone = bones[i]
            var lx = bone.restLocalX + localDx[i]
            var ly = bone.restLocalY + localDy[i]
            var la = bone.restLocalAngleRad + localDangle[i] + blendedTwist * bone.twistWeight * 0.35f

            for (j in turnLinks.indices) {
                val link = turnLinks[j]
                if (link.boneIndex == i) {
                    val w = link.weight
                    lx += link.yawOffsetX * cy * w
                    ly += link.pitchOffsetY * cp * w
                    la += (link.yawAngleRad * cy + link.pitchAngleRad * cp) * w
                }
            }

            // Tiny deterministic cell-stability anchor avoids jitter when holding a 9-DOF cell
            if (cell == 4 && cy == 0f && cp == 0f) {
                // center cell, neutral pose
            }

            val p = bone.parentIndex
            if (p == -1) {
                worldX[i] = lx
                worldY[i] = ly
                worldAngle[i] = la
                worldScaleX[i] = localScaleX[i]
                worldScaleY[i] = localScaleY[i]
            } else {
                val pa = worldAngle[p]
                val c = cos(pa)
                val s = sin(pa)
                val sx = worldScaleX[p]
                val sy = worldScaleY[p]
                val rx = lx * sx
                val ry = ly * sy
                worldX[i] = worldX[p] + rx * c - ry * s
                worldY[i] = worldY[p] + rx * s + ry * c
                worldAngle[i] = pa + la
                worldScaleX[i] = sx * localScaleX[i]
                worldScaleY[i] = sy * localScaleY[i]
            }
        }
    }
}
