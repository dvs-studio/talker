package com.dvsstudio.studioforge

import android.opengl.GLSurfaceView
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import com.dvsstudio.studioforge.stage.BudgetProfile
import com.dvsstudio.studioforge.stage.StageRenderer

/** Skeleton activity. Hosts the Forge Stage GL view. Screens are added per milestone (see AGENTS.md). */
class MainActivity : AppCompatActivity() {
    private var glView: GLSurfaceView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val profile = BudgetProfile.forSdk(android.os.Build.VERSION.SDK_INT, lowRam = false)
        glView = GLSurfaceView(this).apply {
            setEGLContextClientVersion(2)
            setRenderer(StageRenderer(profile))
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        }
        setContentView(glView)
    }

    override fun onResume() { super.onResume(); glView?.onResume() }
    override fun onPause() { super.onPause(); glView?.onPause() }
}
