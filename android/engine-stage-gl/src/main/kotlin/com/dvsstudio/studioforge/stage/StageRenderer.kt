package com.dvsstudio.studioforge.stage

import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import com.dvsstudio.studioforge.contracts.LayerType
import com.dvsstudio.studioforge.contracts.ProjectLimits
import java.util.concurrent.CopyOnWriteArrayList
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

/**
 * Drawable flat-2D layer record consumed by [StageRenderer] without per-frame allocation.
 */
data class StageLayer(
    val id: String,
    val type: LayerType,
    val zIndex: Int,
    var x: Float = 0f,
    var y: Float = 0f,
    var width: Float = 256f,
    var height: Float = 256f,
    var rotationRad: Float = 0f,
    var alpha: Float = 1f,
    var visible: Boolean = true,
    var texture: Texture2D? = null,
    var headSocket: HeadSocketPlayer? = null,
    var alphaChokePx: Int = 0,
    var colorR: Float = 1f,
    var colorG: Float = 1f,
    var colorB: Float = 1f,
    var uvOffsetX: Float = 0f,
    var uvOffsetY: Float = 0f,
    var uvScaleX: Float = 1f,
    var uvScaleY: Float = 1f,
    var cardSorter: CardStage25DSorter? = null,
    var particleSystem: ParticleSprayerSystem? = null,
    var scatterInstances: List<ScatterInstance> = emptyList(),
)

/**
 * Single-context GLES 2.0 StageRenderer (M2, M3, M6).
 *
 * - Strictly flat 2D rendering (`allowExtrusionLook` is always `false`).
 * - GLSL ES 2.0 subset only; no compute shaders.
 * - Pre-allocated [QuadBatch] and orthographic matrix buffers (zero alloc per frame).
 * - Renders `IMAGE`, `HEAD_SOCKET` (dual-OES luma matte), `CARD_STAGE_25D`,
 *   `ARRAY_SCATTER`, `PARTICLE_SPRAYER`, `INK_FRAME_SPAN` (alpha choker),
 *   `WRAP_TILE_25D`, and `COLOR_TINT` layers in ascending `zIndex` order.
 */
class StageRenderer(val profile: BudgetProfile) : GLSurfaceView.Renderer {

    private var texProgram: GlProgram? = null
    private var lumaOesProgram: GlProgram? = null
    private var chokerProgram: GlProgram? = null
    private var solidProgram: GlProgram? = null
    private var wrapProgram: GlProgram? = null

    private val quadBatch = QuadBatch(maxQuads = if (profile.maxTextureSize <= 2048) 512 else 1024)
    private val mvpMatrix = FloatArray(16)
    private val layers = CopyOnWriteArrayList<StageLayer>()

    @Volatile
    var currentFrameIndex: Int = 0

    @Volatile
    var isPlaying: Boolean = true

    @Volatile
    var fps: Int = 24

    @Volatile
    var globalAlphaChokePx: Int = 0

    @Volatile
    var stageBackgroundR: Float = 0.06f
    @Volatile
    var stageBackgroundG: Float = 0.07f
    @Volatile
    var stageBackgroundB: Float = 0.09f

    private var viewportWidth = 1280
    private var viewportHeight = 720
    private var lastFrameNs = 0L

    fun setLayers(newLayers: List<StageLayer>) {
        val sorted = newLayers.sortedBy { it.zIndex }
        layers.clear()
        layers.addAll(sorted)
    }

    fun addOrReplaceLayer(layer: StageLayer) {
        layers.removeAll { it.id == layer.id }
        layers.add(layer)
        val sorted = layers.sortedBy { it.zIndex }
        layers.clear()
        layers.addAll(sorted)
    }

    fun releaseSockets() {
        for (i in layers.indices) {
            layers[i].headSocket?.releaseDecoders()
        }
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glClearColor(stageBackgroundR, stageBackgroundG, stageBackgroundB, 1f)
        GLES20.glEnable(GLES20.GL_BLEND)
        GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA)
        GLES20.glDisable(GLES20.GL_DEPTH_TEST)

        texProgram = GlProgram.compile(Shaders.QUAD_VERTEX, Shaders.TEXTURE_FRAGMENT)
        lumaOesProgram = GlProgram.compile(Shaders.QUAD_VERTEX, Shaders.LUMA_OES_FRAGMENT)
        chokerProgram = GlProgram.compile(Shaders.QUAD_VERTEX, Shaders.ALPHA_CHOKER_FRAGMENT)
        solidProgram = GlProgram.compile(Shaders.QUAD_VERTEX, Shaders.SOLID_COLOR_FRAGMENT)
        wrapProgram = GlProgram.compile(Shaders.QUAD_VERTEX, Shaders.WRAP_TILE_FRAGMENT)

        for (i in layers.indices) {
            layers[i].headSocket?.attachGlTextures()
        }
        lastFrameNs = System.nanoTime()
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        viewportWidth = width.coerceAtLeast(1)
        viewportHeight = height.coerceAtLeast(1)
        GLES20.glViewport(0, 0, viewportWidth, viewportHeight)
        val hw = viewportWidth * 0.5f
        val hh = viewportHeight * 0.5f
        OrthoMatrix.ortho(mvpMatrix, -hw, hw, -hh, hh, -1000f, 1000f)
    }

    override fun onDrawFrame(gl: GL10?) {
        val nowNs = System.nanoTime()
        val dtSec = if (lastFrameNs == 0L) 0.016f else ((nowNs - lastFrameNs) * 1e-9f).coerceIn(0f, 0.1f)
        lastFrameNs = nowNs

        GLES20.glClearColor(stageBackgroundR, stageBackgroundG, stageBackgroundB, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)

        for (i in layers.indices) {
            val layer = layers[i]
            if (!layer.visible || layer.alpha <= 0f) continue
            when (layer.type) {
                LayerType.IMAGE -> drawTexturedLayer(layer)
                LayerType.HEAD_SOCKET -> drawHeadSocketLayer(layer)
                LayerType.INK_FRAME_SPAN -> drawInkLayer(layer)
                LayerType.WRAP_TILE_25D -> drawWrapTileLayer(layer)
                LayerType.CARD_STAGE_25D -> drawCardStageLayer(layer)
                LayerType.ARRAY_SCATTER -> drawScatterLayer(layer)
                LayerType.PARTICLE_SPRAYER -> drawParticleLayer(layer, dtSec)
                LayerType.COLOR_TINT -> drawSolidLayer(layer, softPoint = false)
                else -> Unit
            }
        }
    }

    private fun drawTexturedLayer(layer: StageLayer) {
        val tex = layer.texture ?: return
        val prog = texProgram ?: return
        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glUniform1i(prog.uniform("uTex"), 0)
        GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)
        tex.bind(0)
        quadBatch.begin()
        quadBatch.pushQuad(layer.x, layer.y, layer.width, layer.height, layer.rotationRad)
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawHeadSocketLayer(layer: StageLayer) {
        val socket = layer.headSocket ?: return
        if (!socket.isReady) return
        val prog = lumaOesProgram ?: return
        socket.stepToFrame(currentFrameIndex)

        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, socket.colourOesTextureId)
        GLES20.glUniform1i(prog.uniform("uColourOes"), 0)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE1)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, socket.matteOesTextureId)
        GLES20.glUniform1i(prog.uniform("uMatteOes"), 1)
        GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)

        quadBatch.begin()
        quadBatch.pushQuad(layer.x, layer.y, layer.width, layer.height, layer.rotationRad)
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawInkLayer(layer: StageLayer) {
        val tex = layer.texture ?: return
        val prog = chokerProgram ?: return
        val choke = (layer.alphaChokePx + globalAlphaChokePx)
            .coerceIn(ProjectLimits.INK_OFFSET_MIN_PX, ProjectLimits.INK_OFFSET_MAX_PX)
        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glUniform1i(prog.uniform("uTex"), 0)
        GLES20.glUniform2f(prog.uniform("uTexelStep"), 1f / tex.width.toFloat(), 1f / tex.height.toFloat())
        GLES20.glUniform1f(prog.uniform("uChokeAmount"), choke.toFloat())
        GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)
        tex.bind(0)
        quadBatch.begin()
        quadBatch.pushQuad(layer.x, layer.y, layer.width, layer.height, layer.rotationRad)
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawWrapTileLayer(layer: StageLayer) {
        val tex = layer.texture ?: return
        val prog = wrapProgram ?: return
        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glUniform1i(prog.uniform("uTex"), 0)
        GLES20.glUniform2f(prog.uniform("uUvOffset"), layer.uvOffsetX, layer.uvOffsetY)
        GLES20.glUniform2f(prog.uniform("uUvScale"), layer.uvScaleX, layer.uvScaleY)
        GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)
        tex.bind(0)
        quadBatch.begin()
        quadBatch.pushQuad(layer.x, layer.y, layer.width, layer.height, layer.rotationRad)
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawCardStageLayer(layer: StageLayer) {
        val sorter = layer.cardSorter ?: return
        val tex = layer.texture ?: return
        val prog = texProgram ?: return
        sorter.sortByDepth()

        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glUniform1i(prog.uniform("uTex"), 0)
        GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)
        tex.bind(0)

        quadBatch.begin()
        for (i in 0 until sorter.count) {
            val idx = sorter.order[i]
            val ok = quadBatch.pushQuad(
                layer.x + sorter.x[idx],
                layer.y + sorter.y[idx],
                sorter.width[idx],
                sorter.height[idx],
                sorter.rotationRad[idx],
            )
            if (!ok) {
                quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
                quadBatch.pushQuad(
                    layer.x + sorter.x[idx],
                    layer.y + sorter.y[idx],
                    sorter.width[idx],
                    sorter.height[idx],
                    sorter.rotationRad[idx],
                )
            }
        }
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawScatterLayer(layer: StageLayer) {
        val items = layer.scatterInstances
        if (items.isEmpty()) return
        val tex = layer.texture ?: return
        val prog = texProgram ?: return

        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glUniform1i(prog.uniform("uTex"), 0)
        GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)
        tex.bind(0)

        quadBatch.begin()
        for (i in items.indices) {
            val it = items[i]
            val rad = it.rotationDeg * DEG_TO_RAD
            if (!quadBatch.pushQuad(layer.x + it.x, layer.y + it.y, it.width, it.height, rad)) {
                quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
                quadBatch.pushQuad(layer.x + it.x, layer.y + it.y, it.width, it.height, rad)
            }
        }
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawParticleLayer(layer: StageLayer, dtSec: Float) {
        val system = layer.particleSystem ?: return
        if (isPlaying) {
            system.step(dtSec)
        }
        val prog = if (layer.texture != null) texProgram else solidProgram
        prog ?: return
        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        if (layer.texture != null) {
            GLES20.glUniform1i(prog.uniform("uTex"), 0)
            GLES20.glUniform1f(prog.uniform("uAlpha"), layer.alpha)
            layer.texture?.bind(0)
        } else {
            GLES20.glUniform4f(prog.uniform("uColor"), layer.colorR, layer.colorG, layer.colorB, layer.alpha)
            GLES20.glUniform1f(prog.uniform("uSoftPoint"), 1f)
        }
        quadBatch.begin()
        system.submitToBatch(quadBatch)
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    private fun drawSolidLayer(layer: StageLayer, softPoint: Boolean) {
        val prog = solidProgram ?: return
        prog.use()
        GLES20.glUniformMatrix4fv(prog.uniform("uMvp"), 1, false, mvpMatrix, 0)
        GLES20.glUniform4f(prog.uniform("uColor"), layer.colorR, layer.colorG, layer.colorB, layer.alpha)
        GLES20.glUniform1f(prog.uniform("uSoftPoint"), if (softPoint) 1f else 0f)
        quadBatch.begin()
        quadBatch.pushQuad(layer.x, layer.y, layer.width, layer.height, layer.rotationRad)
        quadBatch.flush(prog.attrib("aPos"), prog.attrib("aUv"))
    }

    fun release() {
        releaseSockets()
        texProgram?.release()
        lumaOesProgram?.release()
        chokerProgram?.release()
        solidProgram?.release()
        wrapProgram?.release()
        texProgram = null
        lumaOesProgram = null
        chokerProgram = null
        solidProgram = null
        wrapProgram = null
    }

    companion object {
        private const val DEG_TO_RAD = (Math.PI / 180.0).toFloat()
    }
}
