package com.dvsstudio.studioforge.rig

/**
 * Flat FloatArray Verlet solver for a chain of points (SPEC section 1, :engine:rig-core).
 * Layout: x0,y0,px0,py0,x1,y1,... (current then previous position). No object allocation per step.
 */
class Verlet(pointCount: Int, private val damping: Float = 0.98f) {
    val state = FloatArray(pointCount * 4)
    val pinned = BooleanArray(pointCount)
    private val restLength = FloatArray(pointCount) // distance to the next point

    fun place(i: Int, x: Float, y: Float) {
        state[i * 4] = x; state[i * 4 + 1] = y; state[i * 4 + 2] = x; state[i * 4 + 3] = y
    }

    fun setRest(i: Int, length: Float) { restLength[i] = length }

    /** One integration step. gravityY is in pixels per step squared. */
    fun step(gravityY: Float, iterations: Int = 4) {
        val n = state.size / 4
        for (i in 0 until n) {
            if (pinned[i]) continue
            val x = state[i * 4]; val y = state[i * 4 + 1]
            val px = state[i * 4 + 2]; val py = state[i * 4 + 3]
            state[i * 4] = x + (x - px) * damping
            state[i * 4 + 1] = y + (y - py) * damping + gravityY
            state[i * 4 + 2] = x; state[i * 4 + 3] = y
        }
        repeat(iterations) { constrain() }
    }

    private fun constrain() {
        val n = state.size / 4
        for (i in 0 until n - 1) {
            val ax = state[i * 4]; val ay = state[i * 4 + 1]
            val bx = state[i * 4 + 4]; val by = state[i * 4 + 5]
            val dx = bx - ax; val dy = by - ay
            val d = kotlin.math.sqrt(dx * dx + dy * dy)
            if (d == 0f) continue
            val diff = (d - restLength[i]) / d
            val aPinned = pinned[i]; val bPinned = pinned[i + 1]
            val shareA = if (aPinned && bPinned) 0f else if (aPinned) 0f else if (bPinned) 1f else 0.5f
            val shareB = 1f - shareA
            if (!aPinned) { state[i * 4] += dx * diff * shareA; state[i * 4 + 1] += dy * diff * shareA }
            if (!bPinned) { state[i * 4 + 4] -= dx * diff * shareB; state[i * 4 + 5] -= dy * diff * shareB }
        }
    }
}
