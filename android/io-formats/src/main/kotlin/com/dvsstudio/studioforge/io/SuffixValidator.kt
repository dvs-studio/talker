package com.dvsstudio.studioforge.io

/** Forge Head round-trip file naming: _chr (colour), _matte (mask), _meta.json (sidecar). */
object SuffixValidator {
    private val chr = Regex(""".*_chr\.(mp4|webm)$""", RegexOption.IGNORE_CASE)
    private val matte = Regex(""".*_matte\.(mp4|webm)$""", RegexOption.IGNORE_CASE)
    private val meta = Regex(""".*_meta\.json$""", RegexOption.IGNORE_CASE)

    fun isColour(name: String) = chr.matches(name)
    fun isMatte(name: String) = matte.matches(name)
    fun isMeta(name: String) = meta.matches(name)

    /** A pair is valid when a colour file and a matte file share the same stem. */
    fun pairStem(colour: String, matte: String): String? {
        if (!isColour(colour) || !isMatte(matte)) return null
        val a = colour.substringBeforeLast("_chr.")
        val b = matte.substringBeforeLast("_matte.")
        return if (a == b) a else null
    }
}
