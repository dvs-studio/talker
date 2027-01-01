package com.dvsstudio.studioforge.io

import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Writes ZIP bundles atomically: all content goes into a sibling `<name>.tmp`
 * file first, then it is moved into place on success. If anything fails, the
 * temporary file is deleted so no partial bundle or stray `.tmp` remains.
 */
object AtomicZip {

    /** Returns the sibling temporary file used while writing [target]. */
    fun tempFileFor(target: File): File = File(target.parentFile ?: File("."), "${target.name}.tmp")

    /** Writes an in-memory map of entry names to byte arrays atomically to [target]. */
    fun write(target: File, entries: Map<String, ByteArray>) {
        writeStreaming(target, entries.keys.toList()) { name, out ->
            out.write(entries.getValue(name))
        }
    }

    /**
     * Streams each entry in [entryNames] into a temporary ZIP and atomically
     * replaces [target] only after the archive closes cleanly.
     */
    fun writeStreaming(
        target: File,
        entryNames: List<String>,
        writeEntry: (name: String, out: OutputStream) -> Unit,
    ) {
        val seen = HashSet<String>(entryNames.size)
        val normalized = entryNames.map { raw ->
            val safe = validateEntryName(raw)
            if (!seen.add(safe)) {
                throw IllegalArgumentException("Duplicate ZIP entry name: $safe")
            }
            safe
        }

        target.parentFile?.let { parent ->
            if (!parent.exists() && !parent.mkdirs()) {
                throw IOException("Failed to create parent directory: ${parent.absolutePath}")
            }
        }

        val tmpFile = tempFileFor(target)
        var succeeded = false
        try {
            ZipOutputStream(BufferedOutputStream(FileOutputStream(tmpFile))).use { zos ->
                for (name in normalized) {
                    val entry = ZipEntry(name)
                    zos.putNextEntry(entry)
                    writeEntry(name, zos)
                    zos.closeEntry()
                }
                zos.finish()
            }
            moveAtomically(tmpFile, target)
            succeeded = true
        } finally {
            if (!succeeded && tmpFile.exists()) {
                tmpFile.delete()
            }
        }
    }

    /** Validates that a ZIP entry name is relative and free of traversal or separator tricks. */
    internal fun validateEntryName(raw: String): String {
        if (raw.isBlank()) {
            throw IllegalArgumentException("ZIP entry name must not be blank")
        }
        if (raw.indexOf('\u0000') >= 0) {
            throw IllegalArgumentException("ZIP entry name contains NUL byte: $raw")
        }
        if (raw.contains('\\')) {
            throw IllegalArgumentException("ZIP entry name must use '/' separators only: $raw")
        }
        if (raw.startsWith('/')) {
            throw IllegalArgumentException("ZIP entry name must not be absolute: $raw")
        }
        if (raw.length >= 2 && raw[1] == ':' && raw[0].isLetter()) {
            throw IllegalArgumentException("ZIP entry name must not contain a drive prefix: $raw")
        }
        val segments = raw.split('/')
        for (seg in segments) {
            if (seg == ".." || seg == ".") {
                throw IllegalArgumentException("ZIP entry name contains unsafe path segment '$seg': $raw")
            }
        }
        return raw
    }

    private fun moveAtomically(source: File, target: File) {
        val srcPath = source.toPath()
        val dstPath = target.toPath()
        try {
            Files.move(
                srcPath,
                dstPath,
                StandardCopyOption.REPLACE_EXISTING,
                StandardCopyOption.ATOMIC_MOVE,
            )
        } catch (_: AtomicMoveNotSupportedException) {
            Files.move(srcPath, dstPath, StandardCopyOption.REPLACE_EXISTING)
        }
    }
}
