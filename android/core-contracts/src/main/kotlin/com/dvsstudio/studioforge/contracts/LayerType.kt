package com.dvsstudio.studioforge.contracts

/** Unified layer registry from SPEC Part C section 2. Order is stable: it is saved in project files. */
enum class LayerType(val gpuBacking: String, val hasAudio: Boolean, val implemented: Boolean) {
    IMAGE("Static texture + mesh", false, true),
    HEAD_SOCKET("Dual video/sequence + luma shader", true, false),
    WRAP_TILE_25D("Seamless UV tile + twist mesh", false, false),
    MASK_SILHOUETTE("Stencil / SDF clip", false, false),
    VFX_CHROMA_LOOP("Single video + key shader", true, false),
    INK_FRAME_SPAN("Bounding-box frame cache", false, false),
    BONE_RIG("Transform / probe solver", false, false),
    NULL_SOCKET("Transform only", false, true),
    ARRAY_SCATTER("Instanced / sorted quads", false, false),
    PARTICLE_SPRAYER("Instanced VFX quads", false, false),
    CARD_STAGE_25D("Depth-sorted 2D quads", false, false),
    VECTOR_SHAPE("Cached tessellation / atlas", false, false),
    LAYER_GROUP("Pass-through / gated FBO", false, false),
    COLOR_TINT("Shader uniform pass", false, false),
    CAMERA("View matrix", false, true);
}
