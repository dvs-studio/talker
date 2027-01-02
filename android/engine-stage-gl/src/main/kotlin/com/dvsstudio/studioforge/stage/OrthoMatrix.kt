package com.dvsstudio.studioforge.stage

/**
 * Zero-allocation 4x4 orthographic projection matrix builder for flat 2D rendering.
 * Writes column-major OpenGL matrices into a caller-provided [FloatArray] of length 16.
 */
object OrthoMatrix {

    /**
     * Builds an orthographic matrix mapping `[left, right] x [bottom, top] x [near, far]`
     * into OpenGL NDC `[-1, 1]^3`.
     */
    fun ortho(
        out: FloatArray,
        left: Float,
        right: Float,
        bottom: Float,
        top: Float,
        near: Float = -1000f,
        far: Float = 1000f,
    ) {
        require(out.size >= 16) { "out matrix must have length >= 16" }
        val rl = right - left
        val tb = top - bottom
        val fn = far - near
        require(rl != 0f && tb != 0f && fn != 0f) { "Orthographic bounds must be non-degenerate" }

        out[0] = 2f / rl
        out[1] = 0f
        out[2] = 0f
        out[3] = 0f

        out[4] = 0f
        out[5] = 2f / tb
        out[6] = 0f
        out[7] = 0f

        out[8] = 0f
        out[9] = 0f
        out[10] = -2f / fn
        out[11] = 0f

        out[12] = -(right + left) / rl
        out[13] = -(top + bottom) / tb
        out[14] = -(far + near) / fn
        out[15] = 1f
    }

    /** Multiplies column-major 4x4 matrices `out = a * b` without allocating. */
    fun multiply(out: FloatArray, a: FloatArray, b: FloatArray) {
        for (col in 0 until 4) {
            val b0 = b[col * 4]
            val b1 = b[col * 4 + 1]
            val b2 = b[col * 4 + 2]
            val b3 = b[col * 4 + 3]
            out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
            out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
            out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
            out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
        }
    }
}
