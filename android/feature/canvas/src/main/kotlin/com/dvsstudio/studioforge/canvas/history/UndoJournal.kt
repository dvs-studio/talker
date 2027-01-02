package com.dvsstudio.studioforge.canvas.history

/** One tile bitmap snapshot saved before a stroke mutates that tile. */
data class TileSnapshot(
    val tileKey: Long,
    val width: Int,
    val height: Int,
    val pixels: IntArray,
)

/** One reversible drawing stroke containing only the tiles it touched. */
data class UndoEntry(
    val label: String,
    val beforeTiles: List<TileSnapshot>,
    val afterTiles: List<TileSnapshot>,
)

/**
 * Bounded undo/redo journal for Forge Ink (`history/`, capped at 40 entries
 * to match the web apps — AGENTS.md M4).
 */
class UndoJournal(val maxEntries: Int = DEFAULT_MAX_ENTRIES) {
    private val undoStack = ArrayDeque<UndoEntry>()
    private val redoStack = ArrayDeque<UndoEntry>()

    val canUndo: Boolean get() = undoStack.isNotEmpty()
    val canRedo: Boolean get() = redoStack.isNotEmpty()
    val undoCount: Int get() = undoStack.size
    val redoCount: Int get() = redoStack.size

    fun record(entry: UndoEntry) {
        if (entry.beforeTiles.isEmpty()) return
        undoStack.addLast(entry)
        while (undoStack.size > maxEntries) {
            undoStack.removeFirst()
        }
        redoStack.clear()
    }

    fun undo(): UndoEntry? {
        val entry = undoStack.removeLastOrNull() ?: return null
        redoStack.addLast(entry)
        while (redoStack.size > maxEntries) {
            redoStack.removeFirst()
        }
        return entry
    }

    fun redo(): UndoEntry? {
        val entry = redoStack.removeLastOrNull() ?: return null
        undoStack.addLast(entry)
        while (undoStack.size > maxEntries) {
            undoStack.removeFirst()
        }
        return entry
    }

    fun clear() {
        undoStack.clear()
        redoStack.clear()
    }

    companion object {
        const val DEFAULT_MAX_ENTRIES = 40
    }
}
