package com.dvsstudio.studioforge.contracts

/** Wrap modes supported by WRAP_TILE_25D layers (SPEC Part C section 2). */
enum class WrapMode(val factor: Int) {
    WRAP_1X(ProjectLimits.WRAP_MODE_1X),
    WRAP_2X(ProjectLimits.WRAP_MODE_2X),
    WRAP_720(ProjectLimits.WRAP_MODE_720),
}

/** Distribution pattern for ARRAY_SCATTER layers. */
enum class ScatterMode { UNIFORM, RANDOMIZED }

/** Target visual backing for ARRAY_SCATTER layers (strictly flat 2D). */
enum class ScatterItemType { IMAGE, CARD_STAGE_25D }

/** Emission style for PARTICLE_SPRAYER layers. */
enum class SprayerMode { RAIN, SPRAYER }

/** Render backing for each particle emitted by PARTICLE_SPRAYER. */
enum class ParticleVisual { DEFAULT_POINT, IMAGE, IMAGE_SEQUENCE }

/** Round-trip proxy quality preset for Forge Head sockets. */
enum class HeadProxyPreset { FAST_DRAFT, EXACT_SYNC }

/** Config for WRAP_TILE_25D layers with 360-degree wrap slider and Top/Mid/Bot twist. */
data class WrapTileConfig(
    val wrapMode: WrapMode = WrapMode.WRAP_1X,
    val wrapAngleDeg: Float = 0f,
    val twistTop: Float = 0f,
    val twistMid: Float = 0f,
    val twistBot: Float = 0f,
)

/** Config for flat 2D CARD_STAGE_25D scene cards (zero extrusion enforced). */
data class CardStage25DConfig(
    val x: Float = 0f,
    val y: Float = 0f,
    val z: Float = 0f,
    val width: Float = 256f,
    val height: Float = 256f,
    val rotationDeg: Float = 0f,
)

/** Config for deterministic ARRAY_SCATTER layers (SPEC Part C section 2 & 3). */
data class ArrayScatterConfig(
    val mode: ScatterMode = ScatterMode.RANDOMIZED,
    val itemType: ScatterItemType = ScatterItemType.IMAGE,
    val count: Int = 16,
    val seed: Long = 1337L,
    val minX: Float = -512f,
    val maxX: Float = 512f,
    val minY: Float = -256f,
    val maxY: Float = 256f,
    val minZ: Float = 0f,
    val maxZ: Float = 10f,
    val itemWidth: Float = 96f,
    val itemHeight: Float = 96f,
    val minScale: Float = 0.75f,
    val maxScale: Float = 1.25f,
    val maxRotationDeg: Float = 15f,
    val antiOverlap: Boolean = true,
) {
    init {
        require(count >= 0) { "count must be >= 0" }
        require(maxX >= minX && maxY >= minY && maxZ >= minZ) { "Invalid scatter bounds" }
        require(minScale > 0f && maxScale >= minScale) { "Invalid scatter scale range" }
    }
}

/** Config for PARTICLE_SPRAYER layers (rain or firefly/image-sequence sprayer). */
data class ParticleSprayerConfig(
    val mode: SprayerMode = SprayerMode.SPRAYER,
    val visual: ParticleVisual = ParticleVisual.DEFAULT_POINT,
    val maxInstances: Int = 128,
    val seed: Long = 42L,
    val emitterX: Float = 0f,
    val emitterY: Float = 0f,
    val spreadX: Float = 400f,
    val spreadY: Float = 200f,
    val speedX: Float = 0f,
    val speedY: Float = -120f,
    val sizePx: Float = 8f,
    val sequenceFrames: Int = 1,
    val sequenceFps: Float = 12f,
) {
    init {
        require(maxInstances >= 0) { "maxInstances must be >= 0" }
        require(sequenceFrames >= 1) { "sequenceFrames must be >= 1" }
    }
}

/** Config for VECTOR_SHAPE layers (bake-on-edit roughing gated by BudgetProfile). */
data class VectorShapeConfig(
    val fillHex: Long = 0xFFFFFFFF,
    val seamlessTexturePath: String? = null,
    val outlineColorHex: Long = 0xFF000000,
    val outlineWidthPx: Float = 2f,
    val outlineBlurPx: Float = 0f,
    val roughingEnabled: Boolean = false,
)

/** Config for LAYER_GROUP (pass-through by default, FBO isolation gated by BudgetProfile). */
data class LayerGroupConfig(
    val isolateFbo: Boolean = false,
    val opacity: Float = 1f,
) {
    init {
        require(opacity.isFinite() && opacity in 0f..1f) { "opacity must be in [0, 1]" }
    }
}

/** Config for pinned INK_FRAME_SPAN scratch layers with Alpha Choker (-20..+20 px). */
data class InkSpanConfig(
    val startFrame: Int = 0,
    val endFrame: Int = 24,
    val alphaOffsetPx: Int = 0,
    val featherPx: Float = 1.5f,
) {
    val clampedOffsetPx: Int
        get() = alphaOffsetPx.coerceIn(ProjectLimits.INK_OFFSET_MIN_PX, ProjectLimits.INK_OFFSET_MAX_PX)
}

/** Config for HEAD_SOCKET Forge Head round-trip layers. */
data class HeadSocketConfig(
    val activeTakeStem: String,
    val backupTakeStem: String? = null,
    val proxyPreset: HeadProxyPreset = HeadProxyPreset.FAST_DRAFT,
    val fps: Int = 24,
) {
    init {
        require(activeTakeStem.isNotBlank()) { "activeTakeStem must not be blank" }
        require(fps > 0) { "fps must be > 0" }
    }
}
