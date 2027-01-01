package com.dvsstudio.studioforge.io

/** One mouth key: time in seconds and a shape code (e.g. "AI", "rest"). */
data class MouthKey(val timeSec: Double, val shape: String)

/** Parsers for lip-sync data from the web apps (SPEC section 1, :io:bridge). */
object LipSyncParsers {

    /** Rhubarb: one line per key, "time<TAB>shape". Blank and bad lines are skipped. */
    fun parseRhubarb(text: String): List<MouthKey> =
        text.lineSequence().mapNotNull { line ->
            val parts = line.split('\t')
            if (parts.size < 2) return@mapNotNull null
            val t = parts[0].trim().toDoubleOrNull() ?: return@mapNotNull null
            MouthKey(t, parts[1].trim())
        }.toList()

    /** Moho letters mapped to the shape names used across the suite (SPEC Part 3.3). */
    private val mohoMap = mapOf(
        'A' to "MBP",
        'B' to "etc",
        'C' to "E",
        'D' to "AI",
        'E' to "O",
        'F' to "U",
        'G' to "FV",
        'H' to "L",
        'X' to "rest",
    )

    /**
     * Papagayo / Preston Blair phoneme names mapped to the 10 canonical shape codes
     * shared across the DVS Studio Suite (`AI`, `E`, `O`, `U`, `WQ`, `FV`, `L`, `MBP`, `etc`, `rest`).
     */
    private val papagayoMap = mapOf(
        "AI" to "AI",
        "E" to "E",
        "O" to "O",
        "U" to "U",
        "WQ" to "WQ",
        "FV" to "FV",
        "L" to "L",
        "MBP" to "MBP",
        "ETC" to "etc",
        "REST" to "rest",
        // Common alternate rest token exported by older tools
        "X" to "rest",
    )

    private val whitespace = Regex("\\s+")

    /** Maps a single Papagayo phoneme token (case-insensitive) to the suite shape code. */
    fun mapPapagayoPhoneme(token: String): String? =
        papagayoMap[token.trim().uppercase()]

    /** Moho .dat: header line "MohoSwitch1", then "frame<space>letter" lines. */
    fun parseMohoDat(text: String, fps: Int): List<MouthKey> {
        require(fps > 0) { "fps must be > 0, got $fps" }
        if (!text.trimStart().startsWith("MohoSwitch1")) return emptyList()
        return text.lineSequence().drop(1).mapNotNull { line ->
            val p = line.trim().split(whitespace)
            if (p.size < 2) return@mapNotNull null
            val frame = p[0].toIntOrNull() ?: return@mapNotNull null
            val shape = mohoMap[p[1].firstOrNull()?.uppercaseChar() ?: return@mapNotNull null]
                ?: return@mapNotNull null
            MouthKey(frame / fps.toDouble(), shape)
        }.toList()
    }

    /**
     * Papagayo .dat: expects a header line (`MohoSwitch1` or `Papagayo`), followed
     * by `frame<TAB|space>phoneme` lines (optional trailing `# comment` supported,
     * matching Lip Sync Studio's exporter). Blank and malformed lines are skipped.
     */
    fun parsePapagayoDat(text: String, fps: Int): List<MouthKey> {
        require(fps > 0) { "fps must be > 0, got $fps" }
        val lines = text.lineSequence().map { it.trim() }.filter { it.isNotEmpty() }.toList()
        if (lines.isEmpty()) return emptyList()

        val header = lines.first()
        val hasValidHeader =
            header.equals("MohoSwitch1", ignoreCase = true) ||
                header.startsWith("Papagayo", ignoreCase = true)
        if (!hasValidHeader) return emptyList()

        return lines.drop(1).mapNotNull { rawLine ->
            val noComment = rawLine.substringBefore('#').trim()
            if (noComment.isEmpty()) return@mapNotNull null
            val parts = noComment.split(whitespace)
            if (parts.size < 2) return@mapNotNull null
            val frame = parts[0].toIntOrNull() ?: return@mapNotNull null
            if (frame < 0) return@mapNotNull null
            val shape = mapPapagayoPhoneme(parts[1]) ?: return@mapNotNull null
            MouthKey(frame / fps.toDouble(), shape)
        }
    }
}
