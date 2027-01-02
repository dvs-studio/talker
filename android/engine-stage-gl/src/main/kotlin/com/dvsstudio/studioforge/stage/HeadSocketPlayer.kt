package com.dvsstudio.studioforge.stage

import android.graphics.SurfaceTexture
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.view.Surface
import com.dvsstudio.studioforge.contracts.HeadProxyPreset
import java.io.File

/**
 * Paired `_chr` + `_matte` video decoder bound to two `GL_TEXTURE_EXTERNAL_OES`
 * SurfaceTextures on the single StageRenderer GL context (M3).
 *
 * Syncs both streams by **frame index**, never by wall-clock timestamp, so the
 * colour stream and matte stream cannot drift apart. Supports A/B take swapping
 * and `FAST_DRAFT` / `EXACT_SYNC` presets.
 *
 * Call [attachGlTextures] on the GL thread, [stepToFrame] once per rendered frame,
 * and [release] inside `onPause()`.
 */
class HeadSocketPlayer(
    val socketId: String,
    private val fps: Int = 24,
    var preset: HeadProxyPreset = HeadProxyPreset.FAST_DRAFT,
) {
    init {
        require(socketId.isNotBlank()) { "socketId must not be blank" }
        require(fps > 0) { "fps must be > 0" }
    }

    var colourOesTextureId: Int = 0
        private set
    var matteOesTextureId: Int = 0
        private set
    var currentFrameIndex: Int = -1
        private set
    var activeColourFile: File? = null
        private set
    var activeMatteFile: File? = null
        private set
    var backupColourFile: File? = null
        private set
    var backupMatteFile: File? = null
        private set

    private var colourSurfaceTex: SurfaceTexture? = null
    private var matteSurfaceTex: SurfaceTexture? = null
    private var colourSurface: Surface? = null
    private var matteSurface: Surface? = null

    private var colourStream: DecoderStream? = null
    private var matteStream: DecoderStream? = null
    private val bufferInfo = MediaCodec.BufferInfo()

    val isReady: Boolean
        get() = colourOesTextureId != 0 && matteOesTextureId != 0 && colourStream != null && matteStream != null

    /** Creates the two OES textures and SurfaceTextures on the active GL thread. */
    fun attachGlTextures() {
        releaseGlTextures()
        val ids = IntArray(2)
        GLES20.glGenTextures(2, ids, 0)
        colourOesTextureId = ids[0]
        matteOesTextureId = ids[1]
        configureOesTexture(colourOesTextureId)
        configureOesTexture(matteOesTextureId)

        colourSurfaceTex = SurfaceTexture(colourOesTextureId)
        matteSurfaceTex = SurfaceTexture(matteOesTextureId)
        colourSurface = Surface(colourSurfaceTex)
        matteSurface = Surface(matteSurfaceTex)
    }

    /** Configures the active `_chr`/`_matte` pair and optional B-take pair for A/B swap. */
    fun bindTakes(
        colourFile: File,
        matteFile: File,
        altColourFile: File? = null,
        altMatteFile: File? = null,
    ) {
        activeColourFile = colourFile
        activeMatteFile = matteFile
        backupColourFile = altColourFile
        backupMatteFile = altMatteFile
        reopenDecoders()
    }

    /** Swaps between take A and take B without losing socket configuration. */
    fun swapTake(): Boolean {
        val altC = backupColourFile ?: return false
        val altM = backupMatteFile ?: return false
        val prevC = activeColourFile
        val prevM = activeMatteFile
        activeColourFile = altC
        activeMatteFile = altM
        backupColourFile = prevC
        backupMatteFile = prevM
        reopenDecoders()
        return true
    }

    /**
     * Advances or seeks both decoders to the exact same [targetFrameIndex]
     * (`targetFrameIndex / fps`), keeping colour and matte locked together.
     */
    fun stepToFrame(targetFrameIndex: Int) {
        val clamped = targetFrameIndex.coerceAtLeast(0)
        val cStream = colourStream ?: return
        val mStream = matteStream ?: return
        if (clamped == currentFrameIndex) {
            colourSurfaceTex?.updateTexImage()
            matteSurfaceTex?.updateTexImage()
            return
        }

        val targetUs = (clamped * 1_000_000L) / fps.toLong()
        val seekMode = when (preset) {
            HeadProxyPreset.FAST_DRAFT -> MediaExtractor.SEEK_TO_CLOSEST_SYNC
            HeadProxyPreset.EXACT_SYNC -> MediaExtractor.SEEK_TO_PREVIOUS_SYNC
        }

        val needsSeek = currentFrameIndex < 0 || clamped < currentFrameIndex || clamped - currentFrameIndex > fps
        if (needsSeek) {
            cStream.seekTo(targetUs, seekMode)
            mStream.seekTo(targetUs, seekMode)
        }

        val cOk = cStream.decodeUntilFrame(targetUs, bufferInfo, preset == HeadProxyPreset.EXACT_SYNC)
        val mOk = mStream.decodeUntilFrame(targetUs, bufferInfo, preset == HeadProxyPreset.EXACT_SYNC)
        if (cOk && mOk) {
            colourSurfaceTex?.updateTexImage()
            matteSurfaceTex?.updateTexImage()
            currentFrameIndex = clamped
        }
    }

    /** Releases decoders and surfaces cleanly (required in `onPause()`). */
    fun releaseDecoders() {
        colourStream?.release()
        colourStream = null
        matteStream?.release()
        matteStream = null
        currentFrameIndex = -1
    }

    /** Releases both decoders and GL OES textures. */
    fun release() {
        releaseDecoders()
        releaseGlTextures()
    }

    private fun reopenDecoders() {
        releaseDecoders()
        val cFile = activeColourFile ?: return
        val mFile = activeMatteFile ?: return
        val cSurf = colourSurface ?: return
        val mSurf = matteSurface ?: return
        if (!cFile.exists() || !mFile.exists()) return
        colourStream = DecoderStream.open(cFile, cSurf)
        matteStream = DecoderStream.open(mFile, mSurf)
        currentFrameIndex = -1
    }

    private fun releaseGlTextures() {
        colourSurface?.release()
        colourSurface = null
        matteSurface?.release()
        matteSurface = null
        colourSurfaceTex?.release()
        colourSurfaceTex = null
        matteSurfaceTex?.release()
        matteSurfaceTex = null

        if (colourOesTextureId != 0 || matteOesTextureId != 0) {
            val ids = intArrayOf(colourOesTextureId, matteOesTextureId)
            GLES20.glDeleteTextures(2, ids, 0)
            colourOesTextureId = 0
            matteOesTextureId = 0
        }
    }

    private fun configureOesTexture(texId: Int) {
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
    }

    private class DecoderStream(
        private val extractor: MediaExtractor,
        private val codec: MediaCodec,
    ) {
        private var inputEos = false

        fun seekTo(targetUs: Long, mode: Int) {
            codec.flush()
            extractor.seekTo(targetUs, mode)
            inputEos = false
        }

        fun decodeUntilFrame(targetUs: Long, info: MediaCodec.BufferInfo, exact: Boolean): Boolean {
            var safetySteps = 0
            while (safetySteps < 120) {
                safetySteps++
                if (!inputEos) {
                    val inIdx = codec.dequeueInputBuffer(TIMEOUT_US)
                    if (inIdx >= 0) {
                        val buf = codec.getInputBuffer(inIdx)
                        if (buf != null) {
                            val size = extractor.readSampleData(buf, 0)
                            if (size < 0) {
                                codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                inputEos = true
                            } else {
                                codec.queueInputBuffer(inIdx, 0, size, extractor.sampleTime, 0)
                                extractor.advance()
                            }
                        }
                    }
                }

                val outIdx = codec.dequeueOutputBuffer(info, TIMEOUT_US)
                if (outIdx >= 0) {
                    val reached = !exact || info.presentationTimeUs >= targetUs ||
                        (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
                    codec.releaseOutputBuffer(outIdx, reached)
                    if (reached) return true
                } else if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER && inputEos) {
                    return false
                }
            }
            return false
        }

        fun release() {
            try {
                codec.stop()
            } catch (_: Exception) {
            }
            codec.release()
            extractor.release()
        }

        companion object {
            private const val TIMEOUT_US = 2_000L

            fun open(file: File, outputSurface: Surface): DecoderStream? {
                val extractor = MediaExtractor()
                return try {
                    extractor.setDataSource(file.absolutePath)
                    var videoTrack = -1
                    var format: MediaFormat? = null
                    for (i in 0 until extractor.trackCount) {
                        val f = extractor.getTrackFormat(i)
                        val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                        if (mime.startsWith("video/")) {
                            videoTrack = i
                            format = f
                            break
                        }
                    }
                    if (videoTrack < 0 || format == null) {
                        extractor.release()
                        return null
                    }
                    val mime = format.getString(MediaFormat.KEY_MIME) ?: run {
                        extractor.release()
                        return null
                    }
                    extractor.selectTrack(videoTrack)
                    val codec = MediaCodec.createDecoderByType(mime)
                    codec.configure(format, outputSurface, null, 0)
                    codec.start()
                    DecoderStream(extractor, codec)
                } catch (_: Exception) {
                    extractor.release()
                    null
                }
            }
        }
    }
}
