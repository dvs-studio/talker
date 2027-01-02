package com.dvsstudio.studioforge

import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/**
 * About Animation Studio Forge screen (SPEC Part B, AGENTS.md M9).
 * Lists every verified permissive dependency loaded from `licenses.lock.json`.
 */
class LicensesActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val entries = LicensesRepository.loadAllowed(this)
        val pad = dp(18)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#101218"))
            setPadding(pad, pad, pad, pad)
        }

        val header = TextView(this).apply {
            text = AppInfo.NAME
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F1F5F9"))
        }
        val subtitle = TextView(this).apply {
            text = "Namespace: ${AppInfo.NAMESPACE}\nFlat 2D GLES 2.0 Engine • Permissive licences only (MIT / BSD / Apache-2.0)"
            textSize = 13f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(0, dp(6), 0, dp(16))
        }
        root.addView(header)
        root.addView(subtitle)

        val listContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        if (entries.isEmpty()) {
            listContainer.addView(
                TextView(this).apply {
                    text = "No entries found in licenses.lock.json."
                    setTextColor(Color.parseColor("#E2E8F0"))
                    textSize = 14f
                }
            )
        } else {
            for (entry in entries) {
                val card = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setBackgroundColor(Color.parseColor("#1A1F2B"))
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { bottomMargin = dp(8) }
                }
                card.addView(
                    TextView(this).apply {
                        text = entry.name
                        textSize = 14f
                        typeface = Typeface.DEFAULT_BOLD
                        setTextColor(Color.parseColor("#F8FAFC"))
                    }
                )
                card.addView(
                    TextView(this).apply {
                        text = "${entry.license} • ${entry.tier.name}"
                        textSize = 12f
                        setTextColor(Color.parseColor("#60A5FA"))
                    }
                )
                listContainer.addView(card)
            }
        }

        val scroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f,
            )
            addView(listContainer)
        }
        root.addView(scroll)

        val closeBtn = Button(this).apply {
            text = "Close"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#2563EB"))
            gravity = Gravity.CENTER
            setOnClickListener { finish() }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(12) }
        }
        root.addView(closeBtn)

        setContentView(root)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
