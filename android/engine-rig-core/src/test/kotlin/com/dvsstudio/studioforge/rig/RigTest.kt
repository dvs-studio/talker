package com.dvsstudio.studioforge.rig

import org.junit.Assert.assertEquals
import org.junit.Test

class RigTest {
    @Test fun turnPoseCentreIsCell4() {
        assertEquals(4, TurnPose.cellIndex(0f, 0f))
    }
    @Test fun turnPoseTopLeftIsCell0() {
        assertEquals(0, TurnPose.cellIndex(-1f, 1f))
    }
    @Test fun verletKeepsFirstPointPinned() {
        val v = Verlet(3)
        v.place(0, 0f, 0f); v.place(1, 10f, 0f); v.place(2, 20f, 0f)
        v.setRest(0, 10f); v.setRest(1, 10f)
        v.pinned[0] = true
        v.step(gravityY = 2f)
        assertEquals(0f, v.state[0], 1e-6f)
        assertEquals(0f, v.state[1], 1e-6f)
    }
}
