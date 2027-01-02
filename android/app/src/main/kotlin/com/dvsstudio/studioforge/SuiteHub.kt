package com.dvsstudio.studioforge

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.FileProvider
import com.dvsstudio.studioforge.contracts.ProjectManifest
import com.dvsstudio.studioforge.io.AtomicZip
import java.io.File

/** Installed sibling DVS Studio companion app status (M8). */
data class SiblingAppStatus(
    val displayName: String,
    val packageName: String,
    val installed: Boolean,
)

/**
 * Hub and suite integration helper (M8):
 * - Detects sibling DVS Studio packages declared in `<queries>`.
 * - Stores project data atomically in `filesDir/projects` and caches in `cacheDir/exports`.
 * - Shares project `.zip` bundles via `FileProvider` `content://` URIs (no `sharedUserId`).
 */
object SuiteHub {
    private val siblingPackages = listOf(
        "Lip Sync Studio" to "com.dvsstudio.lipsync",
        "Audio Studio" to "com.dvsstudio.audio",
        "Head Studio" to "com.dvsstudio.headstudio",
    )

    fun projectsDir(context: Context): File = File(context.filesDir, "projects").apply { mkdirs() }

    fun exportsCacheDir(context: Context): File = File(context.cacheDir, "exports").apply { mkdirs() }

    fun detectSiblings(context: Context): List<SiblingAppStatus> {
        val pm = context.packageManager
        return siblingPackages.map { (name, pkg) ->
            val installed = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    pm.getPackageInfo(pkg, 0)
                }
                true
            } catch (_: PackageManager.NameNotFoundException) {
                false
            }
            SiblingAppStatus(displayName = name, packageName = pkg, installed = installed)
        }
    }

    /** Atomically writes a project bundle `.zip` containing `manifest.json` into `filesDir/projects/`. */
    fun saveProjectBundle(context: Context, manifest: ProjectManifest): File {
        val safeName = manifest.name.trim().replace(Regex("[^A-Za-z0-9._-]+"), "_").ifEmpty { "project" }
        val target = File(projectsDir(context), "$safeName.sforge.zip")
        AtomicZip.write(
            target = target,
            entries = mapOf("manifest.json" to manifest.toJson().toByteArray(Charsets.UTF_8)),
        )
        return target
    }

    /** Builds a share-sheet `Intent` backed by `FileProvider` with temporary read permission. */
    fun buildShareBundleIntent(context: Context, bundleFile: File): Intent {
        val authority = "${context.packageName}.fileprovider"
        val uri = FileProvider.getUriForFile(context, authority, bundleFile)
        val share = Intent(Intent.ACTION_SEND).apply {
            type = "application/zip"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, bundleFile.name)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return Intent.createChooser(share, "Share Studio Forge Project")
    }
}
