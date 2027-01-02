package com.dvsstudio.studioforge.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight DAW-lite playback engine backed by Android [AudioTrack] (M5).
 * No VST, no MIDI. Applies clip [AudioClip.volume], fade-in, and fade-out live.
 */
class AudioTrackPlayer {
    private var track: AudioTrack? = null
    private var worker: Thread? = null
    private val playing = AtomicBoolean(false)

    val isPlaying: Boolean get() = playing.get()

    fun play(pcm: PcmAudio, clip: AudioClip) {
        stop()
        val channelMask = if (pcm.channels >= 2) {
            AudioFormat.CHANNEL_OUT_STEREO
        } else {
            AudioFormat.CHANNEL_OUT_MONO
        }
        val minBuf = AudioTrack.getMinBufferSize(
            pcm.sampleRate,
            channelMask,
            AudioFormat.ENCODING_PCM_16BIT,
        ).coerceAtLeast(4096)

        val audioTrack = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(pcm.sampleRate)
                    .setChannelMask(channelMask)
                    .build()
            )
            .setBufferSizeInBytes(minBuf)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()

        track = audioTrack
        playing.set(true)
        audioTrack.play()

        worker = Thread({
            val chunkShorts = 2048
            val buf = ShortArray(chunkShorts)
            val total = pcm.samples.size
            val denom = (pcm.sampleRate * pcm.channels).toDouble().coerceAtLeast(1.0)
            var idx = (clip.sourceOffsetSec * denom).toInt().coerceIn(0, total)
            val endIdx = ((clip.sourceOffsetSec + clip.durationSec) * denom).toInt().coerceIn(idx, total)

            while (playing.get() && idx < endIdx) {
                val n = minOf(chunkShorts, endIdx - idx)
                for (i in 0 until n) {
                    val sampleTime = clip.startSec + ((idx + i) / denom - clip.sourceOffsetSec)
                    val gain = clip.gainAt(sampleTime)
                    val scaled = (pcm.samples[idx + i] * gain).toInt().coerceIn(-32768, 32767)
                    buf[i] = scaled.toShort()
                }
                audioTrack.write(buf, 0, n)
                idx += n
            }
            playing.set(false)
            try {
                audioTrack.stop()
            } catch (_: Exception) {
            }
        }, "StudioForge-AudioTrack").apply { start() }
    }

    fun stop() {
        playing.set(false)
        worker?.join(200)
        worker = null
        track?.let { t ->
            try {
                t.stop()
            } catch (_: Exception) {
            }
            t.release()
        }
        track = null
    }
}
