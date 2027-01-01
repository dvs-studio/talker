package com.dvsstudio.studioforge.io

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.zip.ZipFile

/** Raised when a ZIP bundle fails safety checks or Forge Head suffix validation. */
class InvalidZipException(message: String, cause: Throwable? = null) : IOException(message, cause)

/** Role of a file inside a Forge Head / Studio Forge ZIP bundle. */
enum class ZipEntryRole { COLOUR, MATTE, META, OTHER }

/** Summary of a single validated ZIP entry. */
data class ZipEntryInfo(
    val name: String,
    val role: ZipEntryRole,
    val stem: String?,
    val compressedSize: Long,
    val uncompressedSize: Long,
)

/** A matched Forge Head asset stem inside a ZIP bundle. */
data class HeadBundlePair(
    val stem: String,
    val colourEntry: String,
    val matteEntry: String,
    val metaEntry: String? = null,
)

/** Full inspection result for a ZIP archive. */
data class ZipInspection(
    val entries: List<ZipEntryInfo>,
    val colourEntries: List<String>,
    val matteEntries: List<String>,
    val metaEntries: List<String>,
    val otherEntries: List<String>,
    val pairs: List<HeadBundlePair>,
)

/**
 * Safe ZIP reader with Zip Slip protection, size caps, and Forge Head suffix
 * validation (`_chr`, `_matte`, `_meta.json`) via [SuffixValidator].
 */
object ZipReader {
    const val DEFAULT_MAX_ENTRIES = 1024
    const val DEFAULT_MAX_ENTRY_BYTES = 128L * 1024L * 1024L
    const val DEFAULT_MAX_TOTAL_BYTES = 512L * 1024L * 1024L

    /**
     * Inspects every entry in [file], rejecting path traversal, duplicates,
     * and entry count violations. Classifies `_chr`, `_matte`, and `_meta.json`
     * entries using [SuffixValidator].
     */
    fun inspect(
        file: File,
        maxEntries: Int = DEFAULT_MAX_ENTRIES,
        maxTotalBytes: Long = DEFAULT_MAX_TOTAL_BYTES,
    ): ZipInspection {
        require(maxEntries > 0) { "maxEntries must be > 0" }
        require(maxTotalBytes > 0L) { "maxTotalBytes must be > 0" }
        if (!file.exists() || !file.isFile) {
            throw InvalidZipException("ZIP file does not exist: ${file.absolutePath}")
        }

        val infos = ArrayList<ZipEntryInfo>()
        val colours = ArrayList<String>()
        val mattes = ArrayList<String>()
        val metas = ArrayList<String>()
        val others = ArrayList<String>()
        val seen = HashSet<String>()
        var declaredTotal = 0L

        try {
            ZipFile(file).use { zip ->
                val enumeration = zip.entries()
                while (enumeration.hasMoreElements()) {
                    val entry = enumeration.nextElement()
                    val name = try {
                        AtomicZip.validateEntryName(entry.name)
                    } catch (e: IllegalArgumentException) {
                        throw InvalidZipException("Unsafe ZIP entry '${entry.name}': ${e.message}", e)
                    }

                    if (!seen.add(name)) {
                        throw InvalidZipException("Duplicate ZIP entry: $name")
                    }
                    if (infos.size >= maxEntries) {
                        throw InvalidZipException("ZIP exceeds maximum entry limit ($maxEntries)")
                    }
                    if (entry.isDirectory) continue

                    val size = entry.size
                    if (size > 0L) {
                        declaredTotal += size
                        if (declaredTotal > maxTotalBytes) {
                            throw InvalidZipException("ZIP exceeds maximum uncompressed size limit ($maxTotalBytes bytes)")
                        }
                    }

                    val role: ZipEntryRole
                    val stem: String?
                    when {
                        SuffixValidator.isColour(name) -> {
                            role = ZipEntryRole.COLOUR
                            stem = name.substringBeforeLast("_chr.")
                            colours.add(name)
                        }
                        SuffixValidator.isMatte(name) -> {
                            role = ZipEntryRole.MATTE
                            stem = name.substringBeforeLast("_matte.")
                            mattes.add(name)
                        }
                        SuffixValidator.isMeta(name) -> {
                            role = ZipEntryRole.META
                            stem = name.substringBeforeLast("_meta.json")
                            metas.add(name)
                        }
                        else -> {
                            role = ZipEntryRole.OTHER
                            stem = null
                            others.add(name)
                        }
                    }

                    infos.add(
                        ZipEntryInfo(
                            name = name,
                            role = role,
                            stem = stem,
                            compressedSize = entry.compressedSize,
                            uncompressedSize = size,
                        )
                    )
                }
            }
        } catch (e: InvalidZipException) {
            throw e
        } catch (e: Exception) {
            throw InvalidZipException("Unreadable ZIP archive '${file.name}': ${e.message}", e)
        }

        val pairs = matchPairs(colours, mattes, metas)
        return ZipInspection(
            entries = infos,
            colourEntries = colours,
            matteEntries = mattes,
            metaEntries = metas,
            otherEntries = others,
            pairs = pairs,
        )
    }

    /**
     * Strictly validates a Forge Head round-trip ZIP bundle:
     * - Must contain at least one `_chr`/`_matte` pair.
     * - Every `_chr` must have a matching `_matte` with the exact same stem (and vice versa).
     * - Every `_meta.json` must match an existing pair stem.
     * - Unexpected files outside `_chr`, `_matte`, and `_meta.json` are rejected.
     */
    fun validateHeadBundle(
        file: File,
        maxEntries: Int = DEFAULT_MAX_ENTRIES,
        maxTotalBytes: Long = DEFAULT_MAX_TOTAL_BYTES,
    ): List<HeadBundlePair> {
        val inspection = inspect(file, maxEntries = maxEntries, maxTotalBytes = maxTotalBytes)
        if (inspection.otherEntries.isNotEmpty()) {
            throw InvalidZipException(
                "Unexpected entries in Head bundle (expected _chr, _matte, or _meta.json): ${inspection.otherEntries.joinToString()}"
            )
        }
        val pairedColours = inspection.pairs.mapTo(HashSet()) { it.colourEntry }
        val pairedMattes = inspection.pairs.mapTo(HashSet()) { it.matteEntry }
        val pairedMetas = inspection.pairs.mapNotNullTo(HashSet()) { it.metaEntry }

        val orphanColours = inspection.colourEntries.filter { it !in pairedColours }
        if (orphanColours.isNotEmpty()) {
            throw InvalidZipException("Colour entries missing matching _matte file: ${orphanColours.joinToString()}")
        }
        val orphanMattes = inspection.matteEntries.filter { it !in pairedMattes }
        if (orphanMattes.isNotEmpty()) {
            throw InvalidZipException("Matte entries missing matching _chr file: ${orphanMattes.joinToString()}")
        }
        val orphanMetas = inspection.metaEntries.filter { it !in pairedMetas }
        if (orphanMetas.isNotEmpty()) {
            throw InvalidZipException("Meta entries missing matching _chr/_matte pair: ${orphanMetas.joinToString()}")
        }
        if (inspection.pairs.isEmpty()) {
            throw InvalidZipException("Head bundle contains no valid _chr/_matte pairs")
        }
        return inspection.pairs
    }

    /**
     * Reads a single validated entry from [file] into memory, enforcing [maxBytes]
     * on the actual decompressed stream to guard against zip bombs.
     */
    fun readEntryBytes(
        file: File,
        entryName: String,
        maxBytes: Long = DEFAULT_MAX_ENTRY_BYTES,
    ): ByteArray {
        require(maxBytes > 0L) { "maxBytes must be > 0" }
        val safeName = try {
            AtomicZip.validateEntryName(entryName)
        } catch (e: IllegalArgumentException) {
            throw InvalidZipException("Unsafe entry name '$entryName': ${e.message}", e)
        }
        return try {
            ZipFile(file).use { zip ->
                val entry = zip.getEntry(safeName)
                    ?: throw InvalidZipException("Entry not found in ZIP: $safeName")
                if (entry.isDirectory) {
                    throw InvalidZipException("Entry is a directory, not a file: $safeName")
                }
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                var total = 0L
                zip.getInputStream(entry).use { input ->
                    while (true) {
                        val read = input.read(buf)
                        if (read <= 0) break
                        total += read
                        if (total > maxBytes) {
                            throw InvalidZipException("Entry '$safeName' exceeds max size ($maxBytes bytes)")
                        }
                        out.write(buf, 0, read)
                    }
                }
                out.toByteArray()
            }
        } catch (e: InvalidZipException) {
            throw e
        } catch (e: Exception) {
            throw InvalidZipException("Failed reading ZIP entry '$safeName': ${e.message}", e)
        }
    }

    /**
     * Safely extracts all validated entries from [file] into [destDir].
     * Uses canonical-path checks so no entry can escape [destDir].
     */
    fun extractValidated(
        file: File,
        destDir: File,
        maxEntries: Int = DEFAULT_MAX_ENTRIES,
        maxTotalBytes: Long = DEFAULT_MAX_TOTAL_BYTES,
    ): List<File> {
        val inspection = inspect(file, maxEntries = maxEntries, maxTotalBytes = maxTotalBytes)
        if (!destDir.exists() && !destDir.mkdirs()) {
            throw IOException("Failed to create destination directory: ${destDir.absolutePath}")
        }
        val destCanonical = destDir.canonicalPath + File.separator
        val extracted = ArrayList<File>(inspection.entries.size)
        var totalWritten = 0L
        val buf = ByteArray(8192)

        ZipFile(file).use { zip ->
            for (info in inspection.entries) {
                val entry = zip.getEntry(info.name) ?: continue
                val outFile = File(destDir, info.name)
                if (!outFile.canonicalPath.startsWith(destCanonical)) {
                    throw InvalidZipException("ZIP entry escapes target directory: ${info.name}")
                }
                outFile.parentFile?.let { parent ->
                    if (!parent.exists() && !parent.mkdirs()) {
                        throw IOException("Failed to create directory: ${parent.absolutePath}")
                    }
                }
                zip.getInputStream(entry).use { input ->
                    FileOutputStream(outFile).use { output ->
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            totalWritten += read
                            if (totalWritten > maxTotalBytes) {
                                throw InvalidZipException("Extracted content exceeds limit ($maxTotalBytes bytes)")
                            }
                            output.write(buf, 0, read)
                        }
                    }
                }
                extracted.add(outFile)
            }
        }
        return extracted
    }

    private fun matchPairs(
        colours: List<String>,
        mattes: List<String>,
        metas: List<String>,
    ): List<HeadBundlePair> {
        val pairs = ArrayList<HeadBundlePair>()
        val usedMattes = HashSet<String>()
        val metaByStem = HashMap<String, String>()
        for (meta in metas) {
            val stem = meta.substringBeforeLast("_meta.json")
            if (stem !in metaByStem) {
                metaByStem[stem] = meta
            }
        }
        for (colour in colours) {
            for (matte in mattes) {
                if (matte in usedMattes) continue
                val stem = SuffixValidator.pairStem(colour, matte)
                if (stem != null) {
                    usedMattes.add(matte)
                    pairs.add(
                        HeadBundlePair(
                            stem = stem,
                            colourEntry = colour,
                            matteEntry = matte,
                            metaEntry = metaByStem[stem],
                        )
                    )
                    break
                }
            }
        }
        return pairs
    }
}
