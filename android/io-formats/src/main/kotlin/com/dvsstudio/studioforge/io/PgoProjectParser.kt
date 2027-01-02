package com.dvsstudio.studioforge.io

/**
 * Lightweight reader for hybrid `.pgo` files exported by Lip Sync Studio
 * (Papagayo v1 text header plus optional `// @NON_SPEECH_FOOTER` JSON trailer).
 */
object PgoProjectParser {
    const val FOOTER_MARKER = "// @NON_SPEECH_FOOTER"

    data class PgoSummary(
        val headerLine: String,
        val soundFile: String?,
        val fps: Int,
        val voiceNames: List<String>,
        val hasHybridFooter: Boolean,
        val footerJson: String?,
    )

    fun parseSummary(rawText: String): PgoSummary {
        val markerIdx = rawText.indexOf(FOOTER_MARKER)
        val mainBody = if (markerIdx >= 0) rawText.substring(0, markerIdx) else rawText
        val footerJson = if (markerIdx >= 0) {
            rawText.substring(markerIdx + FOOTER_MARKER.length).trim().takeIf { it.isNotEmpty() }
        } else {
            null
        }

        val lines = mainBody.lineSequence().map { it.trimEnd() }.toList()
        require(lines.isNotEmpty() && lines.first().startsWith("lipsync version 1", ignoreCase = true)) {
            "Unrecognized .pgo format. Expected Papagayo v1 header."
        }

        val soundFile = lines.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }
        val fps = lines.getOrNull(2)?.trim()?.toIntOrNull()?.coerceAtLeast(1) ?: 24

        // Collect voice names immediately following non-numeric line after fps/duration/count
        val voiceNames = ArrayList<String>()
        for (i in 5 until lines.size) {
            val t = lines[i].trim()
            if (t.isEmpty()) continue
            if (t.startsWith("\t") || lines[i].startsWith(" ") || lines[i].startsWith("\t")) continue
            if (t.contains('|') || t.all { it.isDigit() }) continue
            if (!t.any { it == ' ' } && voiceNames.size < 32) {
                voiceNames.add(t)
            }
        }

        return PgoSummary(
            headerLine = lines.first().trim(),
            soundFile = soundFile,
            fps = fps,
            voiceNames = voiceNames,
            hasHybridFooter = footerJson != null,
            footerJson = footerJson,
        )
    }
}
