package com.dvsstudio.studioforge.stage

/**
 * Minimal GLSL ES 2.0 shaders (DX9-class subset). Kept small for the budget profile.
 * No GLSL ES 3.0 features and no compute shaders are used anywhere.
 */
object Shaders {
    const val QUAD_VERTEX = """
attribute vec2 aPos;
attribute vec2 aUv;
uniform mat4 uMvp;
varying vec2 vUv;
void main() {
    gl_Position = uMvp * vec4(aPos, 0.0, 1.0);
    vUv = aUv;
}
"""

    const val TEXTURE_FRAGMENT = """
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uAlpha;
void main() {
    vec4 c = texture2D(uTex, vUv);
    gl_FragColor = vec4(c.rgb, c.a * uAlpha);
}
"""

    /** Luma shader for Head Studio mattes: white is kept, black is removed. */
    const val LUMA_FRAGMENT = """
precision mediump float;
varying vec2 vUv;
uniform sampler2D uColour;
uniform sampler2D uMatte;
void main() {
    vec4 c = texture2D(uColour, vUv);
    float m = texture2D(uMatte, vUv).r;
    gl_FragColor = vec4(c.rgb, c.a * m);
}
"""

    /** Zero-copy OES video luma-matte shader for paired `_chr` and `_matte` SurfaceTextures. */
    const val LUMA_OES_FRAGMENT = """
#extension GL_OES_EGL_image_external : require
precision mediump float;
varying vec2 vUv;
uniform samplerExternalOES uColourOes;
uniform samplerExternalOES uMatteOes;
uniform float uAlpha;
void main() {
    vec4 c = texture2D(uColourOes, vUv);
    float m = texture2D(uMatteOes, vUv).r;
    gl_FragColor = vec4(c.rgb, c.a * m * uAlpha);
}
"""

    /** Simple chroma-key shader for VFX_CHROMA_LOOP overlays. */
    const val CHROMA_KEY_FRAGMENT = """
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uKeyColor;
uniform float uThreshold;
uniform float uSmoothness;
uniform float uAlpha;
void main() {
    vec4 c = texture2D(uTex, vUv);
    float dist = distance(c.rgb, uKeyColor);
    float mask = smoothstep(uThreshold, uThreshold + max(uSmoothness, 0.001), dist);
    gl_FragColor = vec4(c.rgb, c.a * mask * uAlpha);
}
"""

    /**
     * Alpha Choker + feathering fragment shader for INK_FRAME_SPAN.
     * `uOffset` is normalized texel step scaled by `ProjectLimits.INK_OFFSET_MIN_PX..MAX`.
     */
    const val ALPHA_CHOKER_FRAGMENT = """
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelStep;
uniform float uChokeAmount;
uniform float uAlpha;
void main() {
    vec4 center = texture2D(uTex, vUv);
    vec2 s = uTexelStep * abs(uChokeAmount);
    float a1 = texture2D(uTex, vUv + vec2(s.x, 0.0)).a;
    float a2 = texture2D(uTex, vUv - vec2(s.x, 0.0)).a;
    float a3 = texture2D(uTex, vUv + vec2(0.0, s.y)).a;
    float a4 = texture2D(uTex, vUv - vec2(0.0, s.y)).a;
    float choked = center.a;
    if (uChokeAmount > 0.01) {
        choked = max(center.a, max(max(a1, a2), max(a3, a4)));
    } else if (uChokeAmount < -0.01) {
        choked = min(center.a, min(min(a1, a2), min(a3, a4)));
    }
    gl_FragColor = vec4(center.rgb, choked * uAlpha);
}
"""

    /** Solid tint/flash pass for COLOR_TINT and DEFAULT_POINT particle quads. */
    const val SOLID_COLOR_FRAGMENT = """
precision mediump float;
varying vec2 vUv;
uniform vec4 uColor;
uniform float uSoftPoint;
void main() {
    vec2 d = vUv - vec2(0.5);
    float falloff = uSoftPoint > 0.5 ? clamp(1.0 - length(d) * 2.0, 0.0, 1.0) : 1.0;
    gl_FragColor = vec4(uColor.rgb, uColor.a * falloff * falloff);
}
"""

    /** Seamless UV wrap pass for WRAP_TILE_25D layers. */
    const val WRAP_TILE_FRAGMENT = """
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uUvOffset;
uniform vec2 uUvScale;
uniform float uAlpha;
void main() {
    vec2 tiled = fract(vUv * uUvScale + uUvOffset);
    vec4 c = texture2D(uTex, tiled);
    gl_FragColor = vec4(c.rgb, c.a * uAlpha);
}
"""
}
