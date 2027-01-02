package com.dvsstudio.studioforge

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.opengl.GLSurfaceView
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.work.WorkInfo
import androidx.work.WorkManager
import com.dvsstudio.studioforge.aikit.AiKitBundle
import com.dvsstudio.studioforge.aikit.AiKitExporter
import com.dvsstudio.studioforge.audio.AudioClip
import com.dvsstudio.studioforge.audio.StemSplitterWorker
import com.dvsstudio.studioforge.canvas.AlphaChoker
import com.dvsstudio.studioforge.canvas.CanvasExporter
import com.dvsstudio.studioforge.canvas.TileCanvas
import com.dvsstudio.studioforge.contracts.ArrayScatterConfig
import com.dvsstudio.studioforge.contracts.HeadProxyPreset
import com.dvsstudio.studioforge.contracts.LayerRef
import com.dvsstudio.studioforge.contracts.LayerType
import com.dvsstudio.studioforge.contracts.ParticleSprayerConfig
import com.dvsstudio.studioforge.contracts.ProjectLimits
import com.dvsstudio.studioforge.contracts.ProjectManifest
import com.dvsstudio.studioforge.contracts.SprayerMode
import com.dvsstudio.studioforge.stage.ArrayScatterGenerator
import com.dvsstudio.studioforge.stage.BudgetProfile
import com.dvsstudio.studioforge.stage.ParticleSprayerSystem
import com.dvsstudio.studioforge.stage.StageLayer
import com.dvsstudio.studioforge.stage.StageRenderer
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

/**
 * Main Animation Studio Forge workspace (M2-M9).
 *
 * - Hosts ONE `GLSurfaceView` + `StageRenderer` GLES 2.0 context (never creates a second surface).
 * - Phone (<600dp): single-pane stage + scrollable tab bar switching workspace drawers.
 * - Tablet (>=600dp): two-pane horizontal split with a draggable divider.
 * - Flat 2D only; BudgetProfile automatically enabled on API <= 28 or low-RAM devices.
 */
class MainActivity : AppCompatActivity() {

    private enum class WorkspaceTab(val label: String) {
        STAGE("Stage"),
        HEAD("Head"),
        INK("Ink"),
        AUDIO("Audio"),
        CONSTRUCT("Construct"),
        AI_KIT("AI Kit"),
        HUB("Hub"),
    }

    private lateinit var budgetProfile: BudgetProfile
    private lateinit var stageRenderer: StageRenderer
    private var glView: GLSurfaceView? = null
    private var activeTab: WorkspaceTab = WorkspaceTab.STAGE

    // Live workspace state backing the interactive drawers
    private val inkCanvas = TileCanvas(width = 512, height = 512)
    private var headPreset: HeadProxyPreset = HeadProxyPreset.FAST_DRAFT
    private var activeHeadTakeLabel = "Take A"
    private var audioClip = AudioClip("clip-1", "voice.wav", startSec = 0.0, durationSec = 8.0)
    private var activeStemWorkId: UUID? = null

    private lateinit var drawerContainer: LinearLayout
    private lateinit var tabStrip: LinearLayout
    private lateinit var statusLine: TextView
    private lateinit var modalLockOverlay: FrameLayout
    private lateinit var modalProgressBar: ProgressBar
    private lateinit var modalProgressText: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val lowRam = am?.isLowRamDevice ?: false
        budgetProfile = BudgetProfile.forSdk(Build.VERSION.SDK_INT, lowRam)

        stageRenderer = StageRenderer(budgetProfile)
        installInitialParticles()

        val gl = GLSurfaceView(this).apply {
            setEGLContextClientVersion(2)
            setRenderer(stageRenderer)
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        }
        glView = gl

        drawerContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#141821"))
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }

        statusLine = TextView(this).apply {
            text = "${AppInfo.SHORT_NAME} • ${if (budgetProfile == BudgetProfile.BUDGET) "Budget" else "Standard"} profile • GLES 2.0 Flat 2D"
            textSize = 11f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(dp(10), dp(4), dp(10), dp(4))
            setBackgroundColor(Color.parseColor("#0D1016"))
        }

        tabStrip = buildTabStrip()
        val tabScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setBackgroundColor(Color.parseColor("#11151E"))
            addView(tabStrip)
        }

        val drawerScroll = ScrollView(this).apply {
            addView(drawerContainer)
        }

        val isTablet = resources.configuration.smallestScreenWidthDp >= 600
        val contentRoot: View = if (isTablet) {
            buildTabletTwoPane(gl, drawerScroll)
        } else {
            buildPhoneLayout(gl, drawerScroll)
        }

        val shell = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#101218"))
            addView(statusLine, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            addView(tabScroll, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            addView(contentRoot, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        }

        modalLockOverlay = buildStemSplitModalOverlay()
        val frameRoot = FrameLayout(this).apply {
            addView(shell, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            addView(modalLockOverlay, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        }

        setContentView(frameRoot)
        selectTab(WorkspaceTab.STAGE)
    }

    override fun onResume() {
        super.onResume()
        glView?.onResume()
    }

    override fun onPause() {
        stageRenderer.releaseSockets()
        glView?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        stageRenderer.release()
        inkCanvas.release()
        super.onDestroy()
    }

    private fun buildPhoneLayout(gl: View, drawerScroll: View): View =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(gl, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 0.56f))
            addView(
                View(this@MainActivity).apply { setBackgroundColor(Color.parseColor("#253047")) },
                LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(2)),
            )
            addView(drawerScroll, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 0.44f))
        }

    private fun buildTabletTwoPane(gl: View, drawerScroll: View): View {
        val leftPane = FrameLayout(this).apply { addView(gl) }
        val rightPane = FrameLayout(this).apply { addView(drawerScroll) }
        var leftWeight = 0.62f

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            addView(leftPane, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, leftWeight))
        }

        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#334155"))
            setOnTouchListener { _, event ->
                if (event.action == MotionEvent.ACTION_MOVE && container.width > 0) {
                    val rawRatio = (event.rawX / container.width.toFloat()).coerceIn(0.35f, 0.8f)
                    leftWeight = rawRatio
                    (leftPane.layoutParams as LinearLayout.LayoutParams).weight = leftWeight
                    (rightPane.layoutParams as LinearLayout.LayoutParams).weight = 1f - leftWeight
                    container.requestLayout()
                }
                true
            }
        }

        container.addView(divider, LinearLayout.LayoutParams(dp(8), LinearLayout.LayoutParams.MATCH_PARENT))
        container.addView(rightPane, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f - leftWeight))
        return container
    }

    private fun buildTabStrip(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        setPadding(dp(6), dp(4), dp(6), dp(4))
        for (tab in WorkspaceTab.entries) {
            addView(
                Button(this@MainActivity).apply {
                    text = tab.label
                    tag = tab
                    textSize = 12f
                    isAllCaps = false
                    setTextColor(Color.parseColor("#E2E8F0"))
                    setBackgroundColor(Color.parseColor("#1E2433"))
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        dp(36),
                    ).apply { rightMargin = dp(6) }
                    setOnClickListener { selectTab(tab) }
                }
            )
        }
    }

    private fun selectTab(tab: WorkspaceTab) {
        activeTab = tab
        for (i in 0 until tabStrip.childCount) {
            val btn = tabStrip.getChildAt(i) as? Button ?: continue
            val isActive = btn.tag == tab
            btn.setBackgroundColor(Color.parseColor(if (isActive) "#2563EB" else "#1E2433"))
        }
        drawerContainer.removeAllViews()
        when (tab) {
            WorkspaceTab.STAGE -> populateStageDrawer()
            WorkspaceTab.HEAD -> populateHeadDrawer()
            WorkspaceTab.INK -> populateInkDrawer()
            WorkspaceTab.AUDIO -> populateAudioDrawer()
            WorkspaceTab.CONSTRUCT -> populateConstructDrawer()
            WorkspaceTab.AI_KIT -> populateAiKitDrawer()
            WorkspaceTab.HUB -> populateHubDrawer()
        }
    }

    private fun populateStageDrawer() {
        addSectionTitle("Forge Stage • Flat 2D Timeline")
        addInfoText(
            "Single GLES 2.0 context • Max texture: ${budgetProfile.maxTextureSize}px • " +
                "Group FBO: ${if (budgetProfile.allowGroupFbo) "Allowed" else "Off (Budget)"} • Extrusion: Disabled"
        )
        addActionButton(if (stageRenderer.isPlaying) "Pause Stage" else "Play Stage") {
            stageRenderer.isPlaying = !stageRenderer.isPlaying
            selectTab(WorkspaceTab.STAGE)
        }
        addActionButton("Step Frame +1 (Frame ${stageRenderer.currentFrameIndex})") {
            stageRenderer.currentFrameIndex++
            selectTab(WorkspaceTab.STAGE)
        }
        addActionButton("Save Project Bundle (.sforge.zip)") {
            val manifest = ProjectManifest(
                name = "StudioForgeScene",
                fps = stageRenderer.fps,
                width = 1280,
                height = 720,
                layers = listOf(
                    LayerRef("bg", "Background", LayerType.CARD_STAGE_25D, 0),
                    LayerRef("head", "Head Socket", LayerType.HEAD_SOCKET, 1),
                    LayerRef("ink", "Ink Span", LayerType.INK_FRAME_SPAN, 2),
                ),
            )
            val file = SuiteHub.saveProjectBundle(this, manifest)
            toast("Saved ${file.name}")
        }
    }

    private fun populateHeadDrawer() {
        addSectionTitle("Forge Head • 9-DOF Socket & Luma Matte")
        addInfoText("Active take: $activeHeadTakeLabel • Preset: ${headPreset.name}\nDual OES Video synced by frame index.")
        addActionButton("Swap Take A / B") {
            activeHeadTakeLabel = if (activeHeadTakeLabel == "Take A") "Take B" else "Take A"
            toast("Switched Head Socket to $activeHeadTakeLabel")
            selectTab(WorkspaceTab.HEAD)
        }
        addActionButton("Toggle Preset (Fast Draft / Exact Sync)") {
            headPreset = if (headPreset == HeadProxyPreset.FAST_DRAFT) {
                HeadProxyPreset.EXACT_SYNC
            } else {
                HeadProxyPreset.FAST_DRAFT
            }
            toast("Proxy preset: ${headPreset.name}")
            selectTab(WorkspaceTab.HEAD)
        }
    }

    private fun populateInkDrawer() {
        addSectionTitle("Forge Ink • Alpha Choker (-20..+20 px)")
        val chokeLabel = addInfoText("Alpha offset: ${stageRenderer.globalAlphaChokePx} px • Undo stack: ${inkCanvas.undoJournal.undoCount}/${inkCanvas.undoJournal.maxEntries}")
        val slider = SeekBar(this).apply {
            max = ProjectLimits.INK_OFFSET_MAX_PX - ProjectLimits.INK_OFFSET_MIN_PX
            progress = stageRenderer.globalAlphaChokePx - ProjectLimits.INK_OFFSET_MIN_PX
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(sb: SeekBar?, value: Int, fromUser: Boolean) {
                    val px = AlphaChoker.clampOffset(value + ProjectLimits.INK_OFFSET_MIN_PX)
                    stageRenderer.globalAlphaChokePx = px
                    chokeLabel.text = "Alpha offset: $px px • Undo stack: ${inkCanvas.undoJournal.undoCount}/${inkCanvas.undoJournal.maxEntries}"
                }
                override fun onStartTrackingTouch(sb: SeekBar?) {}
                override fun onStopTrackingTouch(sb: SeekBar?) {}
            })
        }
        drawerContainer.addView(slider)
        addActionButton("Undo") {
            val ok = inkCanvas.undo()
            toast(if (ok) "Undid last stroke" else "Nothing to undo")
            selectTab(WorkspaceTab.INK)
        }
        addActionButton("Redo") {
            val ok = inkCanvas.redo()
            toast(if (ok) "Redid stroke" else "Nothing to redo")
            selectTab(WorkspaceTab.INK)
        }
        addActionButton("Export Transparent PNG + White-on-Black Matte") {
            val outDir = SuiteHub.exportsCacheDir(this)
            CanvasExporter.exportTransparentPng(inkCanvas, File(outDir, "ink_layer.png"))
            CanvasExporter.exportMattePng(inkCanvas, File(outDir, "ink_layer_matte.png"), stageRenderer.globalAlphaChokePx)
            toast("Exported ink PNG & matte to cache/exports")
        }
    }

    private fun populateAudioDrawer() {
        addSectionTitle("Audio Mix Drawer • DAW-lite (No VST / MIDI)")
        addInfoText("Clip: ${audioClip.id} (${audioClip.durationSec}s) • Volume: ${(audioClip.volume * 100).toInt()}% • Fade: ${audioClip.fadeInSec}s / ${audioClip.fadeOutSec}s")
        addActionButton("Split Clip at Midpoint") {
            val split = audioClip.splitAt(audioClip.startSec + audioClip.durationSec * 0.5, "clip-${System.currentTimeMillis() % 1000}")
            if (split != null) {
                audioClip = split.first
                toast("Split clip (${split.first.durationSec}s + ${split.second.durationSec}s)")
                selectTab(WorkspaceTab.AUDIO)
            }
        }
        addActionButton("Toggle Fade In/Out (0.5s)") {
            val nextFade = if (audioClip.fadeInSec > 0.0) 0.0 else 0.5
            audioClip = audioClip.copy(fadeInSec = nextFade, fadeOutSec = nextFade)
            selectTab(WorkspaceTab.AUDIO)
        }
        val volLabel = addInfoText("Volume: ${(audioClip.volume * 100).toInt()}%")
        drawerContainer.addView(
            SeekBar(this).apply {
                max = 200
                progress = (audioClip.volume * 100).toInt().coerceIn(0, 200)
                setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(sb: SeekBar?, value: Int, fromUser: Boolean) {
                        audioClip = audioClip.copy(volume = value / 100f)
                        volLabel.text = "Volume: $value%"
                    }
                    override fun onStartTrackingTouch(sb: SeekBar?) {}
                    override fun onStopTrackingTouch(sb: SeekBar?) {}
                })
            }
        )
        addActionButton("Run Stem Splitter (WorkManager + Modal Lock)") {
            startDemoStemSplit()
        }
    }

    private fun populateConstructDrawer() {
        addSectionTitle("Forge Construct • Flat 2D Cards, Array & Particles")
        addInfoText("Strict flat 2D depth-sorted cards. Particle cap: ${ParticleSprayerSystem.maxInstancesFor(budgetProfile)}")
        addActionButton("Switch Particles: Firefly Sprayer") {
            setParticles(SprayerMode.SPRAYER, 0.98f, 0.88f, 0.45f)
            toast("Particles set to Firefly Sprayer")
        }
        addActionButton("Switch Particles: Rain") {
            setParticles(SprayerMode.RAIN, 0.55f, 0.78f, 1.0f)
            toast("Particles set to Rain")
        }
        addActionButton("Generate Deterministic Array Scatter (Seed 1337)") {
            val items = ArrayScatterGenerator.generate(ArrayScatterConfig(seed = 1337L, count = 18))
            toast("Generated ${items.size} deterministic scatter items")
        }
    }

    private fun populateAiKitDrawer() {
        addSectionTitle("Forge AI Kit • 4-File Exporter")
        addInfoText("Writes _reference.png, _guide.png, _prompt.txt, and _character.json to Downloads/StudioForgeAI/<character>/ and copies prompt to clipboard.")
        addActionButton("Export Character AI Kit") {
            try {
                val blankPng = createMinimalPngBytes()
                val result = AiKitExporter.export(
                    context = this,
                    bundle = AiKitBundle(
                        characterName = "Hero",
                        referencePng = blankPng,
                        guidePng = blankPng,
                        promptText = "Flat 2D cel character turnaround, clean dark line art, neutral lighting, no 3D extrusion.",
                        characterJson = "{\"name\":\"Hero\",\"fps\":24,\"grid\":\"3x3\"}",
                    ),
                )
                toast("Exported ${result.writtenFiles.size} files to ${result.folderLabel}")
            } catch (e: Exception) {
                toast("AI Kit export error: ${e.message}")
            }
        }
    }

    private fun populateHubDrawer() {
        addSectionTitle("Suite Hub & About")
        val siblings = SuiteHub.detectSiblings(this)
        val summary = siblings.joinToString("\n") { s ->
            "• ${s.displayName}: ${if (s.installed) "Installed" else "Not installed"}"
        }
        addInfoText(summary)
        addActionButton("Share Project Bundle (.sforge.zip)") {
            val manifest = ProjectManifest(
                name = "SharedScene",
                fps = 24,
                width = 1280,
                height = 720,
                layers = listOf(LayerRef("bg", "Background", LayerType.IMAGE, 0)),
            )
            val bundle = SuiteHub.saveProjectBundle(this, manifest)
            startActivity(SuiteHub.buildShareBundleIntent(this, bundle))
        }
        addActionButton("About Animation Studio Forge & Licences") {
            startActivity(Intent(this, LicensesActivity::class.java))
        }
    }

    private fun installInitialParticles() {
        setParticles(SprayerMode.SPRAYER, 0.98f, 0.88f, 0.45f)
    }

    private fun setParticles(mode: SprayerMode, r: Float, g: Float, b: Float) {
        val cfg = ParticleSprayerConfig(
            mode = mode,
            maxInstances = if (budgetProfile == BudgetProfile.BUDGET) 96 else 220,
            spreadX = 900f,
            spreadY = 600f,
            speedY = if (mode == SprayerMode.RAIN) -220f else 18f,
            sizePx = if (mode == SprayerMode.RAIN) 6f else 12f,
        )
        val layer = StageLayer(
            id = "particles",
            type = LayerType.PARTICLE_SPRAYER,
            zIndex = 10,
            alpha = 0.85f,
            colorR = r,
            colorG = g,
            colorB = b,
            particleSystem = ParticleSprayerSystem(cfg, budgetProfile),
        )
        stageRenderer.addOrReplaceLayer(layer)
    }

    private fun startDemoStemSplit() {
        val sampleFile = File(SuiteHub.exportsCacheDir(this), "mix_input.wav")
        if (!sampleFile.exists()) {
            toast("Place a WAV/MP3 at ${sampleFile.name} in cache/exports to split stems.")
            return
        }
        val req = StemSplitterWorker.createRequest(sampleFile, SuiteHub.exportsCacheDir(this))
        activeStemWorkId = req.id
        modalLockOverlay.visibility = View.VISIBLE
        modalProgressBar.progress = 0
        modalProgressText.text = "Splitting stems… 0%"

        val wm = WorkManager.getInstance(this)
        wm.enqueue(req)
        wm.getWorkInfoByIdLiveData(req.id).observe(this) { info ->
            if (info == null) return@observe
            val pct = info.progress.getInt(StemSplitterWorker.KEY_PROGRESS, 0)
            val eta = info.progress.getInt(StemSplitterWorker.KEY_ETA_SEC, 0)
            modalProgressBar.progress = pct
            modalProgressText.text = "Splitting stems… $pct% (ETA ${eta}s)"
            if (info.state.isFinished) {
                modalLockOverlay.visibility = View.GONE
                val msg = when (info.state) {
                    WorkInfo.State.SUCCEEDED -> "Stem split complete"
                    WorkInfo.State.CANCELLED -> "Stem split cancelled"
                    else -> info.outputData.getString(StemSplitterWorker.KEY_ERROR) ?: "Stem split failed"
                }
                toast(msg)
            }
        }
    }

    private fun buildStemSplitModalOverlay(): FrameLayout {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#1E2433"))
            setPadding(dp(20), dp(18), dp(20), dp(18))
            layoutParams = FrameLayout.LayoutParams(dp(280), FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER)
        }
        modalProgressText = TextView(this).apply {
            text = "Splitting stems…"
            textSize = 14f
            setTextColor(Color.WHITE)
        }
        modalProgressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10); bottomMargin = dp(14) }
        }
        val cancelBtn = Button(this).apply {
            text = "Cancel"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#DC2626"))
            setOnClickListener {
                activeStemWorkId?.let { WorkManager.getInstance(this@MainActivity).cancelWorkById(it) }
                modalLockOverlay.visibility = View.GONE
            }
        }
        card.addView(modalProgressText)
        card.addView(modalProgressBar)
        card.addView(cancelBtn)

        return FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#B0000000"))
            isClickable = true
            isFocusable = true
            visibility = View.GONE
            addView(card)
        }
    }

    private fun createMinimalPngBytes(): ByteArray {
        val bmp = Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(Color.TRANSPARENT)
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        bmp.recycle()
        return out.toByteArray()
    }

    private fun addSectionTitle(text: String) {
        drawerContainer.addView(
            TextView(this).apply {
                this.text = text
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#F8FAFC"))
                setPadding(0, 0, 0, dp(6))
            }
        )
    }

    private fun addInfoText(text: String): TextView {
        val tv = TextView(this).apply {
            this.text = text
            textSize = 12f
            setTextColor(Color.parseColor("#CBD5E1"))
            setPadding(0, 0, 0, dp(8))
        }
        drawerContainer.addView(tv)
        return tv
    }

    private fun addActionButton(label: String, onClick: () -> Unit) {
        drawerContainer.addView(
            Button(this).apply {
                text = label
                isAllCaps = false
                textSize = 12f
                setTextColor(Color.WHITE)
                setBackgroundColor(Color.parseColor("#2563EB"))
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(8) }
                setOnClickListener { onClick() }
            }
        )
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
