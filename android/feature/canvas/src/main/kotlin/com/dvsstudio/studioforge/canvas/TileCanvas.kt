package com.dvsstudio.studioforge.canvas

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import com.dvsstudio.studioforge.canvas.history.TileSnapshot
import com.dvsstudio.studioforge.canvas.history.UndoEntry
import com.dvsstudio.studioforge.canvas.history.UndoJournal
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max

/**
 * Tiled 256x256 bitmap canvas for Forge Ink (M4).
 *
 * Brush strokes touch only intersecting tiles and mark them dirty so GPU uploads
 * and undo snapshots stay bounded on low-RAM Android devices.
 */
class TileCanvas(
    val width: Int,
    val height: Int,
    val undoJournal: UndoJournal = UndoJournal(),
) {
    init {
        require(width > 0 && height > 0) { "Canvas dimensions must be > 0" }
    }

    private val tiles = HashMap<Long, Bitmap>()
    private val dirtyTiles = HashSet<Long>()
    private val pendingBeforeSnapshots = HashMap<Long, TileSnapshot>()

    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
        color = Color.BLACK
    }

    /** Begins an undoable stroke session. */
    fun beginStroke() {
        pendingBeforeSnapshots.clear()
    }

    /** Draws a line segment between `(x0, y0)` and `(x1, y1)` across intersecting tiles. */
    fun drawSegment(
        x0: Float,
        y0: Float,
        x1: Float,
        y1: Float,
        radiusPx: Float,
        color: Int = Color.BLACK,
        eraser: Boolean = false,
    ) {
        val r = radiusPx.coerceAtLeast(0.5f)
        strokePaint.strokeWidth = r * 2f
        strokePaint.color = color
        strokePaint.xfermode = if (eraser) PorterDuffXfermode(PorterDuff.Mode.CLEAR) else null

        val minX = floor(minOf(x0, x1) - r - 2f).toInt().coerceAtLeast(0)
        val maxX = ceil(maxOf(x0, x1) + r + 2f).toInt().coerceAtMost(width - 1)
        val minY = floor(minOf(y0, y1) - r - 2f).toInt().coerceAtLeast(0)
        val maxY = ceil(maxOf(y0, y1) + r + 2f).toInt().coerceAtMost(height - 1)
        if (minX > maxX || minY > maxY) return

        val tx0 = minX / TILE_SIZE
        val tx1 = maxX / TILE_SIZE
        val ty0 = minY / TILE_SIZE
        val ty1 = maxY / TILE_SIZE

        for (ty in ty0..ty1) {
            for (tx in tx0..tx1) {
                val key = tileKey(tx, ty)
                val tile = getOrCreateTile(tx, ty)
                if (key !in pendingBeforeSnapshots) {
                    pendingBeforeSnapshots[key] = snapshotTile(key, tile)
                }
                val originX = (tx * TILE_SIZE).toFloat()
                val originY = (ty * TILE_SIZE).toFloat()
                val canvas = Canvas(tile)
                canvas.drawLine(x0 - originX, y0 - originY, x1 - originX, y1 - originY, strokePaint)
                dirtyTiles.add(key)
            }
        }
    }

    /** Commits the active stroke into [undoJournal] (capped at 40 entries). */
    fun endStroke(label: String = "Brush stroke") {
        if (pendingBeforeSnapshots.isEmpty()) return
        val before = ArrayList<TileSnapshot>(pendingBeforeSnapshots.size)
        val after = ArrayList<TileSnapshot>(pendingBeforeSnapshots.size)
        for ((key, snap) in pendingBeforeSnapshots) {
            val current = tiles[key] ?: continue
            before.add(snap)
            after.add(snapshotTile(key, current))
        }
        pendingBeforeSnapshots.clear()
        undoJournal.record(UndoEntry(label, before, after))
    }

    fun undo(): Boolean {
        val entry = undoJournal.undo() ?: return false
        applySnapshots(entry.beforeTiles)
        return true
    }

    fun redo(): Boolean {
        val entry = undoJournal.redo() ?: return false
        applySnapshots(entry.afterTiles)
        return true
    }

    /** Returns and clears dirty tile coordinates `(tx, ty)` since the last upload. */
    fun consumeDirtyTileKeys(): List<Long> {
        if (dirtyTiles.isEmpty()) return emptyList()
        val copy = dirtyTiles.toList()
        dirtyTiles.clear()
        return copy
    }

    fun tileAt(tx: Int, ty: Int): Bitmap? = tiles[tileKey(tx, ty)]

    /** Composites all allocated tiles into one ARGB_8888 bitmap for export or preview. */
    fun compositeToBitmap(): Bitmap {
        val out = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        for ((key, tile) in tiles) {
            val tx = unpackTx(key)
            val ty = unpackTy(key)
            canvas.drawBitmap(tile, (tx * TILE_SIZE).toFloat(), (ty * TILE_SIZE).toFloat(), null)
        }
        return out
    }

    fun release() {
        for (bmp in tiles.values) {
            bmp.recycle()
        }
        tiles.clear()
        dirtyTiles.clear()
        pendingBeforeSnapshots.clear()
    }

    private fun applySnapshots(snapshots: List<TileSnapshot>) {
        for (snap in snapshots) {
            val bmp = tiles.getOrPut(snap.tileKey) {
                Bitmap.createBitmap(snap.width, snap.height, Bitmap.Config.ARGB_8888)
            }
            bmp.setPixels(snap.pixels, 0, snap.width, 0, 0, snap.width, snap.height)
            dirtyTiles.add(snap.tileKey)
        }
    }

    private fun getOrCreateTile(tx: Int, ty: Int): Bitmap {
        val key = tileKey(tx, ty)
        return tiles.getOrPut(key) {
            val tw = max(1, minOf(TILE_SIZE, width - tx * TILE_SIZE))
            val th = max(1, minOf(TILE_SIZE, height - ty * TILE_SIZE))
            Bitmap.createBitmap(tw, th, Bitmap.Config.ARGB_8888)
        }
    }

    private fun snapshotTile(key: Long, tile: Bitmap): TileSnapshot {
        val pixels = IntArray(tile.width * tile.height)
        tile.getPixels(pixels, 0, tile.width, 0, 0, tile.width, tile.height)
        return TileSnapshot(key, tile.width, tile.height, pixels)
    }

    companion object {
        const val TILE_SIZE = 256

        fun tileKey(tx: Int, ty: Int): Long = (tx.toLong() shl 32) or (ty.toLong() and 0xFFFFFFFFL)
        fun unpackTx(key: Long): Int = (key shr 32).toInt()
        fun unpackTy(key: Long): Int = (key and 0xFFFFFFFFL).toInt()
    }
}
