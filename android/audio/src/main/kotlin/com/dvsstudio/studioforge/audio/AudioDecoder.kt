package com.dvsstudio.studioforge.audio

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Decoded 16-bit signed little-endian PCM audio buffer. */
class PcmAudio(
    val sampleRate: Int,
    val channels: Int,
    val samples: ShortArray,
) {
    val durationSec: Double
        get() = if (sampleRate <= 0 || channels <= 0) 0.0 else samples.size.toDouble() / (sampleRate * channels)
}

/**
 * Decodes WAV (PCM RIFF) and MP3 (via `MediaExtractor` + `MediaCodec`).
 * FLAC is deferred for a later release per AGENTS.md M5.
 */
object AudioDecoder {
    const val MAX_DECODE_DURATION_SEC = 600.0 // hard safety cap: 10 minutes

    fun decode(file: File): PcmAudio {
        require(file.exists() && file.isFile) { "Audio file not found: ${file.absolutePath}" }
        val lower = file.name.lowercase()
        return when {
            lower.endsWith(".wav") -> decodeWav(file)
            lower.endsWith(".mp3") || lower.endsWith(".m4a") || lower.endsWith(".aac") -> decodeWithMediaCodec(file)
            lower.endsWith(".flac") -> throw UnsupportedOperationException("FLAC support is planned after WAV/MP3 (M5).")
            else -> throw UnsupportedOperationException("Unsupported audio format: ${file.name}")
        }
    }

    private fun decodeWav(file: File): PcmAudio {
        val bytes = FileInputStream(file).use { it.readBytes() }
        require(bytes.size >= 44) { "Invalid WAV header (file too small)" }
        val riff = String(bytes, 0, 4, Charsets.US_ASCII)
        val wave = String(bytes, 8, 4, Charsets.US_ASCII)
        require(riff == "RIFF" && wave == "WAVE") { "Not a RIFF/WAVE file" }

        val bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        var pos = 12
        var channels = 1
        var sampleRate = 44100
        var bitsPerSample = 16
        var dataOffset = -1
        var dataSize = 0

        while (pos + 8 <= bytes.size) {
            val chunkId = String(bytes, pos, 4, Charsets.US_ASCII)
            val chunkSize = bb.getInt(pos + 4)
            pos += 8
            if (chunkId == "fmt " && chunkSize >= 16 && pos + 16 <= bytes.size) {
                channels = bb.getShort(pos + 2).toInt().coerceAtLeast(1)
                sampleRate = bb.getInt(pos + 4).coerceAtLeast(8000)
                bitsPerSample = bb.getShort(pos + 14).toInt()
            } else if (chunkId == "data") {
                dataOffset = pos
                dataSize = chunkSize.coerceAtMost(bytes.size - pos).coerceAtLeast(0)
                break
            }
            pos += chunkSize + (chunkSize and 1)
        }

        require(dataOffset >= 0 && bitsPerSample == 16) { "Only 16-bit PCM WAV files are supported" }
        val sampleCount = (dataSize / 2).coerceAtMost((MAX_DECODE_DURATION_SEC * sampleRate * channels).toInt())
        val out = ShortArray(sampleCount)
        val dataBuf = ByteBuffer.wrap(bytes, dataOffset, sampleCount * 2).order(ByteOrder.LITTLE_ENDIAN)
        dataBuf.asShortBuffer().get(out)
        return PcmAudio(sampleRate, channels, out)
    }

    private fun decodeWithMediaCodec(file: File): PcmAudio {
        val extractor = MediaExtractor()
        extractor.setDataSource(file.absolutePath)
        var trackIndex = -1
        var format: MediaFormat? = null
        for (i in 0 until extractor.trackCount) {
            val f = extractor.getTrackFormat(i)
            val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
            if (mime.startsWith("audio/")) {
                trackIndex = i
                format = f
                break
            }
        }
        if (trackIndex < 0 || format == null) {
            extractor.release()
            throw IllegalArgumentException("No audio track found in ${file.name}")
        }

        extractor.selectTrack(trackIndex)
        val mime = format.getString(MediaFormat.KEY_MIME)
            ?: throw IllegalArgumentException("Missing audio MIME type")
        val sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        val maxBytes = (MAX_DECODE_DURATION_SEC * sampleRate * channels * 2).toInt()

        val codec = MediaCodec.createDecoderByType(mime)
        codec.configure(format, null, null, 0)
        codec.start()

        val info = MediaCodec.BufferInfo()
        val pcmBytes = ByteArrayOutputStream()
        var inputDone = false
        var outputDone = false

        try {
            while (!outputDone && pcmBytes.size() < maxBytes) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(5_000L)
                    if (inIdx >= 0) {
                        val buf = codec.getInputBuffer(inIdx)
                        if (buf != null) {
                            val size = extractor.readSampleData(buf, 0)
                            if (size < 0) {
                                codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                inputDone = true
                            } else {
                                codec.queueInputBuffer(inIdx, 0, size, extractor.sampleTime, 0)
                                extractor.advance()
                            }
                        }
                    }
                }
                val outIdx = codec.dequeueOutputBuffer(info, 5_000L)
                if (outIdx >= 0) {
                    val outBuf = codec.getOutputBuffer(outIdx)
                    if (outBuf != null && info.size > 0) {
                        val remaining = (maxBytes - pcmBytes.size()).coerceAtLeast(0)
                        val take = minOf(info.size, remaining)
                        if (take > 0) {
                            val chunk = ByteArray(take)
                            outBuf.position(info.offset)
                            outBuf.get(chunk, 0, take)
                            pcmBytes.write(chunk)
                        }
                    }
                    codec.releaseOutputBuffer(outIdx, false)
                    if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        outputDone = true
                    }
                }
            }
        } finally {
            try {
                codec.stop()
            } catch (_: Exception) {
            }
            codec.release()
            extractor.release()
        }

        val raw = pcmBytes.toByteArray()
        val shortCount = raw.size / 2
        val shorts = ShortArray(shortCount)
        ByteBuffer.wrap(raw, 0, shortCount * 2).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(shorts)
        return PcmAudio(sampleRate, channels, shorts)
    }
}
