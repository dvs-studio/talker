package com.dvsstudio.studioforge.stage

import android.graphics.Bitmap
import android.opengl.GLES20
import android.opengl.GLUtils
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * GLES 2.0 2D texture wrapper that honours [BudgetProfile.maxTextureSize] by
 * downscaling oversized bitmaps prior to upload. Uses `CLAMP_TO_EDGE` and no
 * mipmaps so NPOT textures work reliably on all GLES 2.0 GPUs.
 */
class Texture2D private constructor(
    val textureId: Int,
    val width: Int,
    val height: Int,
) {
    fun bind(unit: Int = 0) {
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + unit)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, textureId)
    }

    fun release() {
        if (textureId != 0) {
            val ids = intArrayOf(textureId)
            GLES20.glDeleteTextures(1, ids, 0)
        }
    }

    companion object {
        fun fromBitmap(
            bitmap: Bitmap,
            profile: BudgetProfile,
            repeatWrap: Boolean = false,
        ): Texture2D {
            val maxDim = max(bitmap.width, bitmap.height)
            val limit = profile.maxTextureSize
            val uploadBitmap = if (maxDim > limit) {
                val scale = limit.toFloat() / maxDim.toFloat()
                val newW = (bitmap.width * scale).roundToInt().coerceAtLeast(1)
                val newH = (bitmap.height * scale).roundToInt().coerceAtLeast(1)
                Bitmap.createScaledBitmap(bitmap, newW, newH, true)
            } else {
                bitmap
            }

            val ids = IntArray(1)
            GLES20.glGenTextures(1, ids, 0)
            val texId = ids[0]
            if (texId == 0) {
                if (uploadBitmap !== bitmap) uploadBitmap.recycle()
                throw IllegalStateException("glGenTextures returned 0")
            }

            val wrap = if (repeatWrap && isPowerOfTwo(uploadBitmap.width) && isPowerOfTwo(uploadBitmap.height)) {
                GLES20.GL_REPEAT
            } else {
                GLES20.GL_CLAMP_TO_EDGE
            }

            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, texId)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, wrap)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, wrap)

            GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, uploadBitmap, 0)
            val outW = uploadBitmap.width
            val outH = uploadBitmap.height
            if (uploadBitmap !== bitmap) uploadBitmap.recycle()
            return Texture2D(texId, outW, outH)
        }

        private fun isPowerOfTwo(value: Int): Boolean = value > 0 && (value and (value - 1)) == 0
    }
}
