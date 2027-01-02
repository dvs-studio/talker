package com.dvsstudio.studioforge.canvas

import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * Atomic PNG exporter for Forge Ink (M4):
 * - Exports transparent PNG artwork.
 * - Exports matching white-on-black matte PNG with Alpha Choker offset (`-20..+20 px`).
 *
 * Always writes to `<file>.tmp` first, then renames into place on success.
 */
object CanvasExporter {

    fun exportTransparentPng(canvas: TileCanvas, target: File) {
        val bmp = canvas.compositeToBitmap()
        try {
            writePngAtomic(bmp, target)
        } finally {
            bmp.recycle()
        }
    }

    fun exportMattePng(canvas: TileCanvas, target: File, alphaOffsetPx: Int = 0) {
        val art = canvas.compositeToBitmap()
        val matte = AlphaChoker.buildWhiteOnBlackMatte(art, alphaOffsetPx)
        try {
            writePngAtomic(matte, target)
        } finally {
            matte.recycle()
            art.recycle()
        }
    }

    private fun writePngAtomic(bitmap: Bitmap, target: File) {
        target.parentFile?.let { parent ->
            if (!parent.exists()) parent.mkdirs()
        }
        val tmp = File(target.parentFile ?: File("."), "${target.name}.tmp")
        var ok = false
        try {
            FileOutputStream(tmp).use { fos ->
                if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, fos)) {
                    throw IllegalStateException("Bitmap.compress(PNG) returned false for ${target.name}")
                }
                fos.flush()
            }
            try {
                Files.move(
                    tmp.toPath(),
                    target.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE,
                )
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
            ok = true
        } finally {
            if (!ok && tmp.exists()) tmp.delete()
        }
    }
}
