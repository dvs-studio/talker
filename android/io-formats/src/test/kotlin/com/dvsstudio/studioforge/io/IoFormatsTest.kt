package com.dvsstudio.studioforge.io

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class IoFormatsTest {
    @Test fun rhubarbParsesTabLines() {
        val keys = LipSyncParsers.parseRhubarb("0.00\tX\n0.50\tD\n\nbad line\n")
        assertEquals(listOf(MouthKey(0.0, "X"), MouthKey(0.5, "D")), keys)
    }
    @Test fun mohoMapsLettersAndFrames() {
        val keys = LipSyncParsers.parseMohoDat("MohoSwitch1\n0 X\n12 D\n", fps = 24)
        assertEquals(listOf("rest", "AI"), keys.map { it.shape })
        assertEquals(0.5, keys[1].timeSec, 1e-9)
    }
    @Test fun mohoRejectsWrongHeader() {
        assertEquals(emptyList<MouthKey>(), LipSyncParsers.parseMohoDat("nope\n0 X", 24))
    }
    @Test fun suffixPairMatchesSameStem() {
        assertEquals("scene1", SuffixValidator.pairStem("scene1_chr.mp4", "scene1_matte.mp4"))
        assertNull(SuffixValidator.pairStem("scene1_chr.mp4", "scene2_matte.mp4"))
    }
}
