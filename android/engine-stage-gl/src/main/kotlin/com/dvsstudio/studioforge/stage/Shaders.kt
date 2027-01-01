package com.dvsstudio.studioforge.stage

/** Minimal GLSL ES 2.0 shaders. Kept small for the budget profile. */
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
}
