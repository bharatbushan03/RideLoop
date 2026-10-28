package com.greencommute.pilot

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.util.Base64
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/** Foreground-only short PCM turns. Audio is never written to disk. */
class RideLoopAudioModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  private val worker = Executors.newSingleThreadExecutor()
  private val generation = AtomicInteger(0)
  private val lock = Any()
  @Volatile private var foreground = context.lifecycleState == LifecycleState.RESUMED
  @Volatile private var recording: AudioRecord? = null
  @Volatile private var playing: AudioTrack? = null
  @Volatile private var busy = false

  init { context.addLifecycleEventListener(this) }
  override fun getName() = "RideLoopAudio"

  @ReactMethod
  fun capture(durationMs: Double, promise: Promise) {
    if (!foreground || context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      promise.reject("MIC_PERMISSION", "Allow microphone access while using the translator.")
      return
    }
    val epoch: Int
    synchronized(lock) {
      if (busy) { promise.reject("AUDIO_BUSY", "Audio is already active."); return }
      busy = true
      epoch = generation.get()
    }
    worker.execute {
      val data = ByteArray(durationMs.toInt().coerceIn(1000, 6000) * 32)
      var recorder: AudioRecord? = null
      var wav: ByteArray? = null
      try {
        if (!foreground || epoch != generation.get()) { promise.resolve(null); return@execute }
        val minimum = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (minimum <= 0) throw IllegalStateException("Microphone format unavailable")
        recorder = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000,
          AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minimum, 4096))
        synchronized(lock) {
          if (!foreground || epoch != generation.get()) { promise.resolve(null); return@execute }
          recording = recorder
          if (recorder.state != AudioRecord.STATE_INITIALIZED) throw IllegalStateException("Microphone unavailable")
          recorder.startRecording()
        }
        var count = 0
        while (count < data.size && foreground && epoch == generation.get()) {
          val read = recorder.read(data, count, minOf(2048, data.size - count))
          if (read <= 0) throw IllegalStateException("Microphone interrupted")
          count += read
        }
        if (!foreground || epoch != generation.get()) { promise.resolve(null); return@execute }
        wav = ByteArray(44 + count)
        val header = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN)
        header.put("RIFF".toByteArray()).putInt(36 + count).put("WAVEfmt ".toByteArray())
        header.putInt(16).putShort(1).putShort(1).putInt(16000).putInt(32000).putShort(2).putShort(16)
        header.put("data".toByteArray()).putInt(count).put(data, 0, count)
        promise.resolve(Base64.encodeToString(wav, Base64.NO_WRAP))
      } catch (_: Exception) {
        if (epoch != generation.get()) promise.resolve(null)
        else promise.reject("MIC_UNAVAILABLE", "Microphone is missing, interrupted, or in use by another app.")
      } finally {
        data.fill(0)
        wav?.fill(0)
        synchronized(lock) {
          runCatching { recorder?.stop() }
          runCatching { recorder?.release() }
          if (recording === recorder) recording = null
          busy = false
        }
      }
    }
  }

  @Suppress("DEPRECATION")
  @ReactMethod
  fun play(base64: String, promise: Promise) {
    if (!foreground || base64.length > 342000) { promise.reject("AUDIO_UNAVAILABLE", "Audio playback is unavailable."); return }
    val epoch: Int
    synchronized(lock) {
      if (busy) { promise.reject("AUDIO_BUSY", "Wait for the microphone to stop before playback."); return }
      busy = true
      epoch = generation.get()
    }
    worker.execute {
      var pcm: ByteArray? = null
      var track: AudioTrack? = null
      val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val focusListener = AudioManager.OnAudioFocusChangeListener { focus ->
        if (focus == AudioManager.AUDIOFOCUS_LOSS || focus == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) stop()
      }
      try {
        if (!foreground || epoch != generation.get()) throw IllegalStateException("Playback stopped")
        pcm = Base64.decode(base64, Base64.NO_WRAP)
        if (pcm.isEmpty() || pcm.size > 256000 || pcm.size % 2 != 0) throw IllegalArgumentException("Invalid audio")
        if (manager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC,
            AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
          throw IllegalStateException("Audio focus unavailable")
        }
        track = AudioTrack.Builder()
          .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
          .setAudioFormat(AudioFormat.Builder().setSampleRate(16000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
          .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.size).build()
        synchronized(lock) {
          if (!foreground || epoch != generation.get()) throw IllegalStateException("Playback stopped")
          playing = track
          if (track.write(pcm, 0, pcm.size) != pcm.size) throw IllegalStateException("Audio write failed")
          track.play()
        }
        val deadline = System.nanoTime() + (pcm.size / 32L + 2000L) * 1000000L
        while (foreground && epoch == generation.get() && track.playbackHeadPosition < pcm.size / 2) {
          if (System.nanoTime() > deadline) throw IllegalStateException("Playback interrupted")
          Thread.sleep(40)
        }
        if (epoch != generation.get()) throw IllegalStateException("Playback stopped")
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("AUDIO_UNAVAILABLE", "Speech playback was interrupted or unavailable.")
      } finally {
        pcm?.fill(0)
        synchronized(lock) {
          runCatching { track?.stop() }
          runCatching { track?.release() }
          if (playing === track) playing = null
          busy = false
        }
        manager.abandonAudioFocus(focusListener)
      }
    }
  }

  @ReactMethod
  fun stop() {
    synchronized(lock) {
      generation.incrementAndGet()
      runCatching { recording?.stop() }
      runCatching { playing?.pause() }
      runCatching { playing?.flush() }
      runCatching { playing?.stop() }
      // Worker finally blocks release objects and zero all transient PCM arrays.
    }
  }

  override fun onHostResume() { foreground = true }
  override fun onHostPause() { foreground = false; stop() }
  override fun onHostDestroy() { foreground = false; stop() }
  override fun invalidate() {
    foreground = false
    stop()
    worker.shutdownNow()
    context.removeLifecycleEventListener(this)
    super.invalidate()
  }
}
