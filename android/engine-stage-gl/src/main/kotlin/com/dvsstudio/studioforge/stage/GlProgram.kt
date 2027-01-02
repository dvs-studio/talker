package com.dvsstudio.studioforge.stage

import android.opengl.GLES20

/**
 * Minimal GLSL ES 2.0 shader program compiler/linker wrapper.
 * Throws [IllegalStateException] with the driver info log on failure.
 */
class GlProgram private constructor(val programId: Int) {

    fun use() {
        GLES20.glUseProgram(programId)
    }

    fun attrib(name: String): Int = GLES20.glGetAttribLocation(programId, name)

    fun uniform(name: String): Int = GLES20.glGetUniformLocation(programId, name)

    fun release() {
        if (programId != 0) {
            GLES20.glDeleteProgram(programId)
        }
    }

    companion object {
        fun compile(vertexSrc: String, fragmentSrc: String): GlProgram {
            val vs = compileShader(GLES20.GL_VERTEX_SHADER, vertexSrc)
            val fs = try {
                compileShader(GLES20.GL_FRAGMENT_SHADER, fragmentSrc)
            } catch (e: Exception) {
                GLES20.glDeleteShader(vs)
                throw e
            }

            val program = GLES20.glCreateProgram()
            if (program == 0) {
                GLES20.glDeleteShader(vs)
                GLES20.glDeleteShader(fs)
                throw IllegalStateException("glCreateProgram returned 0")
            }

            GLES20.glAttachShader(program, vs)
            GLES20.glAttachShader(program, fs)
            GLES20.glLinkProgram(program)

            val linkStatus = IntArray(1)
            GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, linkStatus, 0)
            GLES20.glDeleteShader(vs)
            GLES20.glDeleteShader(fs)

            if (linkStatus[0] == 0) {
                val log = GLES20.glGetProgramInfoLog(program)
                GLES20.glDeleteProgram(program)
                throw IllegalStateException("GLSL link failed: $log")
            }
            return GlProgram(program)
        }

        private fun compileShader(type: Int, source: String): Int {
            val shader = GLES20.glCreateShader(type)
            if (shader == 0) {
                throw IllegalStateException("glCreateShader($type) returned 0")
            }
            GLES20.glShaderSource(shader, source)
            GLES20.glCompileShader(shader)
            val compiled = IntArray(1)
            GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, compiled, 0)
            if (compiled[0] == 0) {
                val log = GLES20.glGetShaderInfoLog(shader)
                GLES20.glDeleteShader(shader)
                throw IllegalStateException("GLSL compile failed (type=$type): $log")
            }
            return shader
        }
    }
}
