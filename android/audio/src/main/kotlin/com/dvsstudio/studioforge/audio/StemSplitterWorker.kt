package com.dvsstudio.studioforge.audio

import android.content.Context
import androidx.work.Data
import androidx.work.OneTimeWorkRequest
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

/**
 * Hard-capped chunked stem splitter executed inside `WorkManager` (M5).
 *
 * Splits an input WAV/MP3 into two lightweight stems (`_voice.wav` and `_bed.wav`)
 * in fixed-size chunks with progress %, ETA seconds, cooperative Cancel (`isStopped`),
 * and atomic `.tmp` write-then-rename output.
 */
class StemSplitterWorker(
    appContext: Context,
    params: WorkerParameters,
) : Worker(appContext, params) {

    override fun doWork(): Result {
        val inputPath = inputData.getString(KEY_INPUT_PATH) ?: return Result.failure()
        val outputDirPath = inputData.getString(KEY_OUTPUT_DIR) ?: return Result.failure()
        val sourceFile = File(inputPath)
        if (!sourceFile.exists()) return Result.failure()

        val pcm = try {
            AudioDecoder.decode(sourceFile)
        } catch (e: Exception) {
            return Result.failure(Data.Builder().putString(KEY_ERROR, e.message ?: "Decode failed").build())
        }

        if (pcm.durationSec > HARD_CAP_DURATION_SEC) {
            return Result.failure(
                Data.Builder()
                    .putString(KEY_ERROR, "Audio exceeds hard cap of ${HARD_CAP_DURATION_SEC.toInt()}s")
                    .build()
            )
        }

        val outDir = File(outputDirPath).apply { mkdirs() }
        val total = pcm.samples.size.coerceAtLeast(1)
        val voiceSamples = ShortArray(total)
        val bedSamples = ShortArray(total)
        val chunkSize = (pcm.sampleRate * pcm.channels * CHUNK_SEC).coerceAtLeast(1024)
        val startMs = System.currentTimeMillis()

        var pos = 0
        while (pos < total) {
            if (isStopped) {
                return Result.failure(Data.Builder().putBoolean(KEY_CANCELLED, true).build())
            }
            val end = minOf(total, pos + chunkSize)
            if (pcm.channels >= 2) {
                // Mid/Side separation: center channel approximates vocal stem, sides hold stereo bed
                var i = pos
                while (i + 1 < end) {
                    val l = pcm.samples[i].toInt()
                    val r = pcm.samples[i + 1].toInt()
                    val mid = ((l + r) / 2).coerceIn(-32768, 32767).toShort()
                    val side = ((l - r) / 2).coerceIn(-32768, 32767).toShort()
                    voiceSamples[i] = mid
                    voiceSamples[i + 1] = mid
                    bedSamples[i] = side
                    bedSamples[i + 1] = (-side.toInt()).coerceIn(-32768, 32767).toShort()
                    i += 2
                }
            } else {
                // Mono fallback: simple energy-gated voice / residual bed split
                for (i in pos until end) {
                    val s = pcm.samples[i]
                    if (abs(s.toInt()) >= MONO_GATE_THRESHOLD) {
                        voiceSamples[i] = s
                        bedSamples[i] = 0
                    } else {
                        voiceSamples[i] = 0
                        bedSamples[i] = s
                    }
                }
            }

            pos = end
            val progressPct = ((pos.toLong() * 100L) / total.toLong()).toInt().coerceIn(0, 100)
            val elapsedSec = ((System.currentTimeMillis() - startMs) / 1000.0).coerceAtLeast(0.05)
            val etaSec = if (progressPct > 0) {
                ((elapsedSec / progressPct) * (100 - progressPct)).toInt().coerceAtLeast(0)
            } else {
                0
            }
            setProgressAsync(
                Data.Builder()
                    .putInt(KEY_PROGRESS, progressPct)
                    .putInt(KEY_ETA_SEC, etaSec)
                    .build()
            )
        }

        val stemBase = sourceFile.nameWithoutExtension
        val voiceFile = File(outDir, "${stemBase}_voice.wav")
        val bedFile = File(outDir, "${stemBase}_bed.wav")
        writeWavAtomic(voiceFile, pcm.sampleRate, pcm.channels, voiceSamples)
        writeWavAtomic(bedFile, pcm.sampleRate, pcm.channels, bedSamples)

        return Result.success(
            Data.Builder()
                .putString(KEY_VOICE_PATH, voiceFile.absolutePath)
                .putString(KEY_BED_PATH, bedFile.absolutePath)
                .build()
        )
    }

    private fun writeWavAtomic(target: File, sampleRate: Int, channels: Int, samples: ShortArray) {
        val tmp = File(target.parentFile ?: File("."), "${target.name}.tmp")
        val dataBytes = samples.size * 2
        val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray(Charsets.US_ASCII))
            putInt(36 + dataBytes)
            put("WAVE".toByteArray(Charsets.US_ASCII))
            put("fmt ".toByteArray(Charsets.US_ASCII))
            putInt(16)
            putShort(1) // PCM
            putShort(channels.toShort())
            putInt(sampleRate)
            putInt(sampleRate * channels * 2)
            putShort((channels * 2).toShort())
            putShort(16)
            put("data".toByteArray(Charsets.US_ASCII))
            putInt(dataBytes)
        }.array()

        val pcmBuf = ByteBuffer.allocate(dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        pcmBuf.asShortBuffer().put(samples)

        var ok = false
        try {
            FileOutputStream(tmp).use { fos ->
                fos.write(header)
                fos.write(pcmBuf.array())
                fos.flush()
            }
            if (!tmp.renameTo(target)) {
                tmp.copyTo(target, overwrite = true)
                tmp.delete()
            }
            ok = true
        } finally {
            if (!ok && tmp.exists()) tmp.delete()
        }
    }

    companion object {
        const val HARD_CAP_DURATION_SEC = 600.0
        private const val CHUNK_SEC = 2
        private const val MONO_GATE_THRESHOLD = 900

        const val KEY_INPUT_PATH = "input_path"
        const val KEY_OUTPUT_DIR = "output_dir"
        const val KEY_PROGRESS = "progress_pct"
        const val KEY_ETA_SEC = "eta_sec"
        const val KEY_VOICE_PATH = "voice_path"
        const val KEY_BED_PATH = "bed_path"
        const val KEY_CANCELLED = "cancelled"
        const val KEY_ERROR = "error"

        fun createRequest(inputFile: File, outputDir: File): OneTimeWorkRequest =
            OneTimeWorkRequestBuilder<StemSplitterWorker>()
                .setInputData(
                    Data.Builder()
                        .putString(KEY_INPUT_PATH, inputFile.absolutePath)
                        .putString(KEY_OUTPUT_DIR, outputDir.absolutePath)
                        .build()
                )
                .build()
    }
}
