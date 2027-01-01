package com.dvsstudio.studioforge.rig

import kotlin.math.roundToInt

/** Pose maths for 9-DOF turn sheets, copied from Head Studio's rules (SPEC Part 3.3). */
object TurnPose {
    /** yaw and pitch in [-1, 1]; positive pitch is up. */
    fun cellCol(yaw: Float): Int = (yaw + 1f).roundToInt().coerceIn(0, 2)

    fun cellRow(pitch: Float): Int = (1f - pitch).roundToInt().coerceIn(0, 2)

    /** Row 0 is top, column 0 is left. */
    fun cellIndex(yaw: Float, pitch: Float): Int = cellRow(pitch) * 3 + cellCol(yaw)
}
