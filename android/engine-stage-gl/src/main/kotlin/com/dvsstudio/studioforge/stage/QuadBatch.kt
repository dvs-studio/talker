package com.dvsstudio.studioforge.stage

import android.opengl.GLES20
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.ShortBuffer
import kotlin.math.cos
import kotlin.math.sin

/**
 * Zero-allocation interleaved quad batch for GLES 2.0 (`aPos.x, aPos.y, aUv.u, aUv.v`).
 *
 * All backing arrays and direct NIO buffers are allocated once in the constructor.
 * Call [begin], append quads with [pushQuad], then call [flush] to issue `glDrawElements`.
 */
class QuadBatch(val maxQuads: Int = 256) {
    private val vertices = FloatArray(maxQuads * FLOATS_PER_QUAD)
    private val indices = ShortArray(maxQuads * INDICES_PER_QUAD)
    private val vertexBuffer: FloatBuffer
    private val indexBuffer: ShortBuffer
    private var quadCount = 0

    init {
        require(maxQuads in 1..MAX_INDEXABLE_QUADS) {
            "maxQuads must be in 1..$MAX_INDEXABLE_QUADS, got $maxQuads"
        }
        for (i in 0 until maxQuads) {
            val vBase = (i * 4).toShort()
            val idxBase = i * INDICES_PER_QUAD
            indices[idxBase] = vBase
            indices[idxBase + 1] = (vBase + 1).toShort()
            indices[idxBase + 2] = (vBase + 2).toShort()
            indices[idxBase + 3] = vBase
            indices[idxBase + 4] = (vBase + 2).toShort()
            indices[idxBase + 5] = (vBase + 3).toShort()
        }
        vertexBuffer = ByteBuffer.allocateDirect(vertices.size * 4)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
        indexBuffer = ByteBuffer.allocateDirect(indices.size * 2)
            .order(ByteOrder.nativeOrder())
            .asShortBuffer()
            .apply {
                put(indices)
                position(0)
            }
    }

    fun begin() {
        quadCount = 0
    }

    /** Appends a flat 2D rotated quad centered at `(cx, cy)`. Returns `false` if batch is full. */
    fun pushQuad(
        cx: Float,
        cy: Float,
        width: Float,
        height: Float,
        rotationRad: Float = 0f,
        u0: Float = 0f,
        v0: Float = 0f,
        u1: Float = 1f,
        v1: Float = 1f,
    ): Boolean {
        if (quadCount >= maxQuads) return false
        val hw = width * 0.5f
        val hh = height * 0.5f
        val c = cos(rotationRad)
        val s = sin(rotationRad)

        val base = quadCount * FLOATS_PER_QUAD
        // Bottom-left
        vertices[base] = cx + (-hw * c - -hh * s)
        vertices[base + 1] = cy + (-hw * s + -hh * c)
        vertices[base + 2] = u0
        vertices[base + 3] = v1
        // Bottom-right
        vertices[base + 4] = cx + (hw * c - -hh * s)
        vertices[base + 5] = cy + (hw * s + -hh * c)
        vertices[base + 6] = u1
        vertices[base + 7] = v1
        // Top-right
        vertices[base + 8] = cx + (hw * c - hh * s)
        vertices[base + 9] = cy + (hw * s + hh * c)
        vertices[base + 10] = u1
        vertices[base + 11] = v0
        // Top-left
        vertices[base + 12] = cx + (-hw * c - hh * s)
        vertices[base + 13] = cy + (-hw * s + hh * c)
        vertices[base + 14] = u0
        vertices[base + 15] = v0

        quadCount++
        return true
    }

    /** Uploads queued quads and draws them with `glDrawElements`. */
    fun flush(posLoc: Int, uvLoc: Int) {
        if (quadCount == 0) return
        val floatCount = quadCount * FLOATS_PER_QUAD
        vertexBuffer.position(0)
        vertexBuffer.put(vertices, 0, floatCount)
        vertexBuffer.position(0)

        GLES20.glEnableVertexAttribArray(posLoc)
        GLES20.glVertexAttribPointer(posLoc, 2, GLES20.GL_FLOAT, false, STRIDE_BYTES, vertexBuffer)

        vertexBuffer.position(2)
        GLES20.glEnableVertexAttribArray(uvLoc)
        GLES20.glVertexAttribPointer(uvLoc, 2, GLES20.GL_FLOAT, false, STRIDE_BYTES, vertexBuffer)

        indexBuffer.position(0)
        GLES20.glDrawElements(
            GLES20.GL_TRIANGLES,
            quadCount * INDICES_PER_QUAD,
            GLES20.GL_UNSIGNED_SHORT,
            indexBuffer,
        )

        GLES20.glDisableVertexAttribArray(posLoc)
        GLES20.glDisableVertexAttribArray(uvLoc)
        quadCount = 0
    }

    companion object {
        const val FLOATS_PER_VERTEX = 4
        const val FLOATS_PER_QUAD = FLOATS_PER_VERTEX * 4
        const val INDICES_PER_QUAD = 6
        const val STRIDE_BYTES = FLOATS_PER_VERTEX * 4
        private const val MAX_INDEXABLE_QUADS = 16383
    }
}
