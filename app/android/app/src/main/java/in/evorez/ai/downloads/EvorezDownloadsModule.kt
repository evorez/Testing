package `in`.evorez.ai.downloads

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/** A small resumable downloader; RNFS's Android resume method is a no-op. */
class EvorezDownloadsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  private val jobs = ConcurrentHashMap<Int, DownloadJob>()
  private val nextId = AtomicInteger(0)

  override fun getName(): String = "EvorezDownloads"

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun start(
      url: String,
      toFile: String,
      headers: ReadableMap?,
      maxBytesPerSecond: Double,
  ): Int {
    val id = nextId.incrementAndGet()
    val requestHeaders = mutableMapOf<String, String>()
    val iterator = headers?.keySetIterator()
    while (iterator != null && iterator.hasNextKey()) {
      val key = iterator.nextKey()
      requestHeaders[key] = headers?.getString(key) ?: ""
    }
    val job = DownloadJob(id, url, toFile, requestHeaders, maxBytesPerSecond)
    jobs[id] = job
    job.start()
    return id
  }

  @ReactMethod fun pause(jobId: Int) { jobs[jobId]?.pause() }
  @ReactMethod fun resume(jobId: Int) { jobs[jobId]?.resume() }
  @ReactMethod fun cancel(jobId: Int) { jobs[jobId]?.cancel() }
  @ReactMethod
  fun setSpeedLimit(jobId: Int, maxBytesPerSecond: Double) {
    jobs[jobId]?.setMaxBytesPerSecond(maxBytesPerSecond)
  }

  // NativeEventEmitter calls these on both platforms.
  @ReactMethod fun addListener(eventName: String) = Unit
  @ReactMethod fun removeListeners(count: Int) = Unit

  private fun emit(jobId: Int, body: WritableMap) {
    reactApplicationContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT_NAME, body)
  }

  private enum class State { RUNNING, PAUSED, CANCELLED, FINISHED }

  private inner class DownloadJob(
      private val id: Int,
      private val url: String,
      private val toFile: String,
      private val headers: Map<String, String>,
      private val initialMaxBytesPerSecond: Double,
  ) {
    @Volatile private var state = State.RUNNING
    @Volatile private var connection: HttpURLConnection? = null
    @Volatile private var pausedNotified = false
    @Volatile private var total = 0L
    private val finished = AtomicBoolean(false)
    private val runId = AtomicInteger(0)
    @Volatile private var maxBytesPerSecond = initialMaxBytesPerSecond
    @Volatile private var validator: String? =
        requestHeaders.entries.firstOrNull {
          it.key.equals("If-Range", ignoreCase = true)
        }?.value?.takeIf { it.isNotEmpty() }

    fun setMaxBytesPerSecond(value: Double) {
      maxBytesPerSecond = value.coerceAtLeast(0.0)
    }

    @Synchronized
    fun start() {
      if (finished.get() || state != State.RUNNING) return
      val expectedRun = runId.incrementAndGet()
      Thread({ run(expectedRun) }, "EvorezDownload-$id").apply {
        isDaemon = true
        start()
      }
    }

    @Synchronized
    fun pause() {
      if (state != State.RUNNING || finished.get()) return
      state = State.PAUSED
      notifyPaused(runId.get())
      connection?.disconnect()
    }

    @Synchronized
    fun resume() {
      if (state != State.PAUSED || finished.get()) return
      pausedNotified = false
      state = State.RUNNING
      start()
    }

    @Synchronized
    fun cancel() {
      if (finished.get()) return
      state = State.CANCELLED
      // Invalidate the old thread immediately; cancellation is final, not
      // a pause, and must also work while a job is paused.
      runId.incrementAndGet()
      connection?.disconnect()
      finishCancelled()
    }

    private fun run(expectedRun: Int) {
      if (expectedRun != runId.get()) return
      try {
        when (state) {
          State.PAUSED -> return
          State.CANCELLED -> {
            finishCancelled()
            return
          }
          else -> Unit
        }
        download(expectedRun)
      } catch (error: Exception) {
        if (expectedRun != runId.get()) return
        when (state) {
          State.PAUSED -> Unit
          State.CANCELLED -> finishCancelled()
          else -> finishFailed(expectedRun, error)
        }
      } finally {
        // Only the current run may clear or disconnect the shared connection.
        // An old run can finish after resume() has started its replacement.
        val active = synchronized(this) {
          if (expectedRun == runId.get()) {
            val current = connection
            connection = null
            current
          } else {
            null
          }
        }
        active?.disconnect()
        notifyPaused(expectedRun)
      }
    }

    private fun download(expectedRun: Int) {
      if (expectedRun != runId.get()) return
      val destination = File(toFile)
      // Range is safe only when the partial file has a validator. Without
      // one, discard the unknown partial before starting a fresh response;
      // otherwise a later failure could pair new bytes with old local data.
      val partialExists = destination.exists()
      var offset =
          if (partialExists && validator != null) destination.length() else 0L
      if (partialExists && offset == 0L) {
          if (!destination.delete()) {
            throw IOException("Could not reset the partial download.")
          }
          validator = null
      }
      var conn = openConnection(url, offset, expectedRun)
      var status = conn.responseCode
      val responseValidator =
          conn.getHeaderField("ETag")?.takeIf { it.isNotEmpty() }
              ?: conn.getHeaderField("Last-Modified")?.takeIf { it.isNotEmpty() }
      if (offset == 0L) validator = responseValidator
      val validatorMismatch =
          offset > 0 && validator != null && responseValidator != null &&
              responseValidator != validator
      val validatorMissing = offset > 0 && responseValidator == null

      // A server can ignore Range and return the whole object. Never append
      // that response to an existing partial file. A 206 with a mismatched
      // Content-Range is just as unsafe, so restart from byte zero instead.
      val restartFromZero = when {
        validatorMismatch || validatorMissing -> true
        offset > 0 && status in 200..299 &&
            status != HttpURLConnection.HTTP_PARTIAL -> true
        offset > 0 && status == HttpURLConnection.HTTP_PARTIAL ->
            contentRangeStart(conn.getHeaderField("Content-Range")) != offset
        offset > 0 && status == 416 -> true
        else -> false
      }
      if (restartFromZero) {
        conn.disconnect()
        // Remove the old bytes before trusting the replacement validator.
        // If this request fails, there is no old partial that a later Range
        // request could accidentally append to.
        if (destination.exists() && !destination.delete()) {
          throw IOException("Could not reset the partial download.")
        }
        validator = null
        offset = 0
        conn = openConnection(url, 0, expectedRun)
        status = conn.responseCode
        val restartedValidator =
            conn.getHeaderField("ETag")?.takeIf { it.isNotEmpty() }
                ?: conn.getHeaderField("Last-Modified")?.takeIf { it.isNotEmpty() }
        validator = restartedValidator
      }

      // A fresh request has no Range header, so any 206 is unexpected. In
      // particular, do not accept a partial representation starting at zero.
      if (status == HttpURLConnection.HTTP_PARTIAL && offset == 0L) {
        throw IOException("Unexpected partial response to a fresh download.")
      }
      if (status !in 200..299) {
        val body = conn.errorStream?.bufferedReader()?.use { it.readText() } ?: ""
        // Do not write an HTTP error page into the model's .part file. The
        // existing partial data is retained for a later retry.
        finishDone(expectedRun, status, offset, body)
        return
      }
      if (offset > 0 && status != HttpURLConnection.HTTP_PARTIAL) {
        throw IOException("The server did not honour the resume range.")
      }

      val responseLength = conn.contentLengthLong
      val totalBytes = when {
        status == HttpURLConnection.HTTP_PARTIAL ->
            contentRangeTotal(conn.getHeaderField("Content-Range"))
                ?: if (responseLength > 0) offset + responseLength else 0L
        responseLength > 0 -> responseLength
        else -> 0L
      }
      total = totalBytes
      emitBegin(
          expectedRun,
          status,
          totalBytes,
          offset,
          conn.getHeaderField("ETag"),
          conn.getHeaderField("Last-Modified"),
      )

      val startedAt = System.currentTimeMillis()
      var bytesThisRun = 0L
      var written = offset
      var lastProgressAt = 0L
      FileOutputStream(destination, offset > 0).use { output ->
        BufferedInputStream(conn.inputStream).use { input ->
          val data = ByteArray(8 * 1024)
          while (true) {
            if (expectedRun != runId.get()) return
            if (state == State.PAUSED) return
            if (state == State.CANCELLED) {
              finishCancelled()
              return
            }
            val count = input.read(data)
            if (count < 0) break
            if (expectedRun != runId.get()) return
            output.write(data, 0, count)
            written += count
            bytesThisRun += count
            val now = System.currentTimeMillis()
            if (now - lastProgressAt >= 250) {
              lastProgressAt = now
              emitProgress(expectedRun, totalBytes, written)
            }
            throttle(bytesThisRun, startedAt)
          }
        }
      }

      if (expectedRun != runId.get()) return
      if (state == State.PAUSED) return
      if (state == State.CANCELLED) {
        finishCancelled()
        return
      }
      emitProgress(expectedRun, totalBytes, written)
      finishDone(expectedRun, status, written, "")
    }

    private fun openConnection(
        initialUrl: String,
        offset: Long,
        expectedRun: Int,
    ): HttpURLConnection {
      var current = URL(initialUrl)
      repeat(5) { attempt ->
        val conn = current.openConnection() as HttpURLConnection
        val inactive = synchronized(this) {
          if (expectedRun != runId.get()) {
            true
          } else {
            // Publish only this run's connection. An older run must never
            // overwrite the connection belonging to a resumed run.
            connection = conn
            state != State.RUNNING
          }
        }
        if (inactive) {
          conn.disconnect()
          throw IOException("Download run is no longer active.")
        }
        conn.instanceFollowRedirects = false
        conn.connectTimeout = 15_000
        conn.readTimeout = 30_000
        headers.forEach { (key, value) ->
          val isRangeHeader =
              key.equals("Range", ignoreCase = true) ||
                  key.equals("If-Range", ignoreCase = true)
          // Generate Range headers below from the validated offset and
          // validator; never trust caller-supplied conditional headers.
          if (isRangeHeader) return@forEach
          conn.setRequestProperty(key, value)
        }
        if (offset > 0) {
          conn.setRequestProperty("Range", "bytes=$offset-")
          validator?.let { conn.setRequestProperty("If-Range", it) }
        }
        conn.connect()
        val status = conn.responseCode
        val stale = synchronized(this) { expectedRun != runId.get() }
        if (stale) {
          conn.disconnect()
          throw IOException("Download run was superseded.")
        }
        if (status == HttpURLConnection.HTTP_MOVED_PERM ||
            status == HttpURLConnection.HTTP_MOVED_TEMP ||
            status == HttpURLConnection.HTTP_SEE_OTHER ||
            status == 307 || status == 308) {
          val location = conn.getHeaderField("Location")
          conn.disconnect()
          if (location.isNullOrEmpty()) throw IOException("Redirect without a location.")
          current = URL(current, location)
          if (attempt == 4) throw IOException("Too many redirects.")
          return@repeat
        }
        return conn
      }
      throw IOException("Could not open the download connection.")
    }

    private fun throttle(bytes: Long, startedAt: Long) {
      while (state == State.RUNNING) {
        val limit = maxBytesPerSecond.toLong()
        if (limit <= 0) return
        val elapsed = (System.currentTimeMillis() - startedAt).coerceAtLeast(0)
        val target = (bytes * 1000) / limit
        val remaining = target - elapsed
        if (remaining <= 0) return
        Thread.sleep(minOf(remaining, 100L))
      }
    }

    @Synchronized
    private fun notifyPaused(expectedRun: Int) {
      if (expectedRun != runId.get() ||
          state != State.PAUSED ||
          pausedNotified ||
          finished.get()) return
      pausedNotified = true
      val body = Arguments.createMap()
      body.putInt("jobId", id)
      body.putString("type", "paused")
      body.putDouble("bytesWritten", File(toFile).length().toDouble())
      body.putDouble("contentLength", total.toDouble())
      emit(id, body)
    }

    @Synchronized
    private fun finishCancelled() {
      if (!finished.compareAndSet(false, true)) return
      state = State.FINISHED
      File(toFile).delete()
      jobs.remove(id, this)
      val body = Arguments.createMap()
      body.putInt("jobId", id)
      body.putString("type", "cancelled")
      emit(id, body)
    }

    @Synchronized
    private fun finishFailed(expectedRun: Int, error: Exception) {
      if (expectedRun != runId.get() || state != State.RUNNING) return
      if (!finished.compareAndSet(false, true)) return
      state = State.FINISHED
      // Keep the partial file for Retry. The next run sends a Range request
      // and validates Content-Range before appending anything.
      jobs.remove(id, this)
      val body = Arguments.createMap()
      body.putInt("jobId", id)
      body.putString("type", "failed")
      body.putString("error", error.message ?: "Download failed")
      body.putDouble("bytesWritten", File(toFile).length().toDouble())
      body.putDouble("contentLength", total.toDouble())
      emit(id, body)
    }

    @Synchronized
    private fun finishDone(
        expectedRun: Int,
        status: Int,
        written: Long,
        bodyText: String,
    ) {
      if (expectedRun != runId.get() || state != State.RUNNING) return
      if (!finished.compareAndSet(false, true)) return
      state = State.FINISHED
      jobs.remove(id, this)
      val body = Arguments.createMap()
      body.putInt("jobId", id)
      body.putString("type", "done")
      body.putInt("statusCode", status)
      body.putDouble("bytesWritten", written.toDouble())
      if (bodyText.isNotEmpty()) body.putString("body", bodyText.take(16_000))
      emit(id, body)
    }

    @Synchronized
    private fun emitBegin(
        expectedRun: Int,
        status: Int,
        total: Long,
        written: Long,
        etag: String?,
        lastModified: String?,
    ) {
      if (expectedRun != runId.get() || state != State.RUNNING || finished.get()) return
      val body = Arguments.createMap()
      body.putInt("jobId", id)
      body.putString("type", "begin")
      body.putInt("statusCode", status)
      body.putDouble("contentLength", total.toDouble())
      body.putDouble("bytesWritten", written.toDouble())
      if (!etag.isNullOrEmpty()) body.putString("etag", etag)
      if (!lastModified.isNullOrEmpty()) {
        body.putString("lastModified", lastModified)
      }
      emit(id, body)
    }

    @Synchronized
    private fun emitProgress(expectedRun: Int, total: Long, written: Long) {
      if (expectedRun != runId.get() || state != State.RUNNING || finished.get()) return
      val body = Arguments.createMap()
      body.putInt("jobId", id)
      body.putString("type", "progress")
      body.putDouble("contentLength", total.toDouble())
      body.putDouble("bytesWritten", written.toDouble())
      emit(id, body)
    }
  }

  private fun contentRangeStart(value: String?): Long? {
    if (value.isNullOrEmpty()) return null
    val match = Regex("bytes\\s+(\\d+)-\\d+/(?:\\d+|\\*)", RegexOption.IGNORE_CASE)
        .find(value) ?: return null
    return match.groupValues[1].toLongOrNull()
  }

  private fun contentRangeTotal(value: String?): Long? {
    if (value.isNullOrEmpty()) return null
    val match = Regex("bytes\\s+\\d+-\\d+/(\\d+)", RegexOption.IGNORE_CASE)
        .find(value) ?: return null
    return match.groupValues[1].toLongOrNull()
  }

  companion object {
    private const val EVENT_NAME = "EvorezDownloadEvent"
  }
}
