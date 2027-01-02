package com.dvsstudio.studioforge.aikit

import android.annotation.TargetApi
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.FileOutputStream

/** Output bundle written to `Downloads/StudioForgeAI/<characterName>/`. */
data class AiKitBundle(
    val characterName: String,
    val referencePng: ByteArray,
    val guidePng: ByteArray,
    val promptText: String,
    val characterJson: String,
)

/** Summary returned after writing all 4 AI Kit files and copying the prompt. */
data class AiKitExportResult(
    val folderLabel: String,
    val writtenFiles: List<String>,
    val promptCopiedToClipboard: Boolean,
)

/**
 * Forge AI Kit 4-file exporter (M7, SPEC Part C section 1).
 *
 * Writes:
 * - `<characterName>_reference.png`
 * - `<characterName>_guide.png`
 * - `<characterName>_prompt.txt`
 * - `<characterName>_character.json`
 *
 * Uses `MediaStore.Downloads` on API 29+ (`Build.VERSION_CODES.Q`) and the legacy
 * Downloads directory on API 26-28 (guarded by `WRITE_EXTERNAL_STORAGE maxSdkVersion="29"`).
 * Runs `MediaScannerConnection` on legacy writes and copies the prompt to the clipboard.
 */
object AiKitExporter {

    private val unsafeChars = Regex("[^A-Za-z0-9._-]+")

    fun sanitizeName(raw: String): String =
        raw.trim().replace(unsafeChars, "_").trim('_', '.').ifEmpty { "character" }

    fun export(context: Context, bundle: AiKitBundle): AiKitExportResult {
        val safeName = sanitizeName(bundle.characterName)
        val relativeFolder = "StudioForgeAI/$safeName"
        val files = listOf(
            Triple("${safeName}_reference.png", "image/png", bundle.referencePng),
            Triple("${safeName}_guide.png", "image/png", bundle.guidePng),
            Triple("${safeName}_prompt.txt", "text/plain", bundle.promptText.toByteArray(Charsets.UTF_8)),
            Triple("${safeName}_character.json", "application/json", bundle.characterJson.toByteArray(Charsets.UTF_8)),
        )

        val writtenNames = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            writeViaMediaStore(context, relativeFolder, files)
        } else {
            writeLegacyDownloads(context, safeName, files)
        }

        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        val copied = if (clipboard != null) {
            clipboard.setPrimaryClip(ClipData.newPlainText("Studio Forge AI Prompt", bundle.promptText))
            true
        } else {
            false
        }

        return AiKitExportResult(
            folderLabel = "Downloads/$relativeFolder",
            writtenFiles = writtenNames,
            promptCopiedToClipboard = copied,
        )
    }

    @TargetApi(Build.VERSION_CODES.Q)
    private fun writeViaMediaStore(
        context: Context,
        relativeFolder: String,
        files: List<Triple<String, String, ByteArray>>,
    ): List<String> {
        val resolver = context.contentResolver
        val written = ArrayList<String>(files.size)
        val relPath = "${Environment.DIRECTORY_DOWNLOADS}/$relativeFolder/"

        for ((displayName, mimeType, bytes) in files) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, displayName)
                put(MediaStore.Downloads.MIME_TYPE, mimeType)
                put(MediaStore.Downloads.RELATIVE_PATH, relPath)
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("MediaStore rejected AI Kit file: $displayName")
            resolver.openOutputStream(uri)?.use { out ->
                out.write(bytes)
                out.flush()
            } ?: throw IllegalStateException("Could not open stream for $displayName")

            values.clear()
            values.put(MediaStore.Downloads.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            written.add(displayName)
        }
        return written
    }

    @Suppress("DEPRECATION")
    private fun writeLegacyDownloads(
        context: Context,
        safeName: String,
        files: List<Triple<String, String, ByteArray>>,
    ): List<String> {
        val downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        val dir = File(downloads, "StudioForgeAI/$safeName")
        if (!dir.exists() && !dir.mkdirs()) {
            throw IllegalStateException("Failed to create AI Kit folder: ${dir.absolutePath}")
        }
        val writtenPaths = ArrayList<String>(files.size)
        val writtenNames = ArrayList<String>(files.size)
        for ((displayName, _, bytes) in files) {
            val target = File(dir, displayName)
            val tmp = File(dir, "$displayName.tmp")
            var ok = false
            try {
                FileOutputStream(tmp).use { it.write(bytes); it.flush() }
                if (!tmp.renameTo(target)) {
                    tmp.copyTo(target, overwrite = true)
                    tmp.delete()
                }
                ok = true
                writtenPaths.add(target.absolutePath)
                writtenNames.add(displayName)
            } finally {
                if (!ok && tmp.exists()) tmp.delete()
            }
        }
        if (writtenPaths.isNotEmpty()) {
            MediaScannerConnection.scanFile(context, writtenPaths.toTypedArray(), null, null)
        }
        return writtenNames
    }
}
