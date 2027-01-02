package com.dvsstudio.studioforge.stage

/**
 * Depth-sorted flat 2D card list for `CARD_STAGE_25D` (M6).
 *
 * Strictly flat 2D: cards are sorted stably by `z` (back-to-front) with an
 * in-place insertion sort on pre-allocated arrays — zero allocations per frame
 * and zero extrusion.
 */
class CardStage25DSorter(maxCards: Int) {
    val x = FloatArray(maxCards)
    val y = FloatArray(maxCards)
    val z = FloatArray(maxCards)
    val width = FloatArray(maxCards)
    val height = FloatArray(maxCards)
    val rotationRad = FloatArray(maxCards)
    val order = IntArray(maxCards)
    var count: Int = 0
        private set

    fun clear() {
        count = 0
    }

    fun addCard(cx: Float, cy: Float, cz: Float, w: Float, h: Float, rotRad: Float = 0f): Boolean {
        if (count >= x.size) return false
        val i = count
        x[i] = cx
        y[i] = cy
        z[i] = cz
        width[i] = w
        height[i] = h
        rotationRad[i] = rotRad
        order[i] = i
        count++
        return true
    }

    /** Stable in-place sort by ascending `z` (farther cards draw first). */
    fun sortByDepth() {
        for (i in 0 until count) {
            order[i] = i
        }
        for (i in 1 until count) {
            val keyIdx = order[i]
            val keyZ = z[keyIdx]
            var j = i - 1
            while (j >= 0 && z[order[j]] > keyZ) {
                order[j + 1] = order[j]
                j--
            }
            order[j + 1] = keyIdx
        }
    }
}
