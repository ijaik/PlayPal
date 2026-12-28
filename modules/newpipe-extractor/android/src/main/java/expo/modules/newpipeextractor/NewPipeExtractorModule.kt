package expo.modules.newpipeextractor
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.PowerManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.exceptions.AgeRestrictedContentException
import org.schabi.newpipe.extractor.exceptions.ContentNotAvailableException
import org.schabi.newpipe.extractor.exceptions.ExtractionException
import org.schabi.newpipe.extractor.exceptions.GeographicRestrictionException
import org.schabi.newpipe.extractor.exceptions.ParsingException
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException
import org.schabi.newpipe.extractor.localization.ContentCountry
import org.schabi.newpipe.extractor.localization.Localization
import org.schabi.newpipe.extractor.stream.AudioStream
import org.schabi.newpipe.extractor.stream.AudioTrackType
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.Stream
import org.schabi.newpipe.extractor.stream.StreamInfo
import java.io.IOException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.net.ssl.SSLException
private val VIDEO_ID_REGEX = Regex("^[A-Za-z0-9_-]{11}$")
private class NetworkOfflineException(cause: Throwable? = null) :
  CodedException("ERR_NETWORK_OFFLINE", "You are offline. Connect to the internet.", cause)
class NewPipeExtractorModule : Module() {
  @Volatile
  private var initialized = false
  @Synchronized
  private fun ensureInitialized() {
    if (!initialized) {
      NewPipe.init(OkHttpDownloader.getInstance(), Localization.DEFAULT, ContentCountry.DEFAULT)
      initialized = true
    }
  }
  @Synchronized
  private fun resetLocked() {
    OkHttpDownloader.resetInstance()
    NewPipe.init(OkHttpDownloader.getInstance(), Localization.DEFAULT, ContentCountry.DEFAULT)
    initialized = true
  }
  private fun mapExtractorError(error: Exception): CodedException {
    if (isNetworkOffline() || isNetworkCause(error)) return NetworkOfflineException(error)
    var hasUnavailable = false
    var hasParsing = false
    var has429 = false
    var has403 = false
    var current: Throwable? = error
    while (current != null) {
      if (current is ReCaptchaException)
        return CodedException("ERR_RECAPTCHA_429", "YouTube rate-limited requests (429).", error)
      if (current is AgeRestrictedContentException ||
        current is GeographicRestrictionException ||
        current is ContentNotAvailableException
      ) hasUnavailable = true
      if (current is ParsingException || current is ExtractionException) hasParsing = true
      val m = current.message
      if (m != null) {
        if (m.contains("429")) has429 = true
        if (m.contains("403")) has403 = true
      }
      current = current.cause
    }
    if (hasUnavailable)
      return CodedException(
        "ERR_CONTENT_UNAVAILABLE",
        error.message ?: "This song is unavailable on YouTube Music.",
        error
      )
    val codeHint = when {
      has429 -> " (429)"
      has403 -> " (403)"
      else -> ""
    }
    if (hasParsing)
      return CodedException("ERR_EXTRACTION_FAILED", "Stream extraction failed$codeHint.", error)
    return CodedException("ERR_EXTRACTION_FAILED", error.message ?: "Stream extraction failed$codeHint.", error)
  }
  private fun isNetworkOffline(): Boolean {
    return try {
      val cm = appContext.reactContext?.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        ?: return false
      val network = cm.activeNetwork ?: return true
      val caps = cm.getNetworkCapabilities(network) ?: return true
      !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    } catch (_: Exception) {
      false
    }
  }
  private fun isNetworkCause(error: Throwable): Boolean {
    return generateSequence(error) { it.cause }.any { cause ->
      cause is UnknownHostException ||
        cause is ConnectException ||
        cause is NoRouteToHostException ||
        cause is SocketTimeoutException ||
        cause is SocketException ||
        cause is SSLException ||
        (cause is IOException && cause.message.orEmpty().let { msg ->
          msg.contains("unable to resolve host", ignoreCase = true) ||
            msg.contains("failed to connect", ignoreCase = true) ||
            msg.contains("network is unreachable", ignoreCase = true) ||
            msg.contains("connection reset", ignoreCase = true) ||
            msg.contains("software caused connection abort", ignoreCase = true) ||
            msg.contains("timed out", ignoreCase = true) ||
            msg.contains("no address associated", ignoreCase = true)
        })
    }
  }
  private fun releaseWakeLock(wl: PowerManager.WakeLock?) {
    if (wl?.isHeld == true) {
      try {
        wl.release()
      } catch (_: Exception) {
      }
    }
  }
  private fun resolveAudioBitrate(stream: AudioStream): Int {
    if (stream.bitrate > 0) return stream.bitrate
    if (stream.averageBitrate > 0) return stream.averageBitrate * 1000
    return 128_000
  }
  private fun toStreamMap(
    url: String,
    mimeType: String,
    bitrate: Int,
    itag: Int,
    contentLength: Long?,
    isAudioOnly: Boolean,
    isOriginalTrack: Boolean,
    deliveryMethod: String
  ): Map<String, Any?> = mapOf(
    "url" to url,
    "mimeType" to mimeType,
    "bitrate" to bitrate,
    "itag" to itag,
    "contentLength" to contentLength?.takeIf { it > 0L }?.toDouble(),
    "isAudioOnly" to isAudioOnly,
    "isOriginalTrack" to isOriginalTrack,
    "deliveryMethod" to deliveryMethod
  )
  private fun toProgressiveMap(
    stream: Stream,
    itag: Int,
    fallbackMime: String,
    bitrate: Int,
    isAudioOnly: Boolean,
    isOriginalTrack: Boolean
  ): Map<String, Any?>? {
    if (stream.deliveryMethod != DeliveryMethod.PROGRESSIVE_HTTP || !stream.isUrl) {
      return null
    }
    val url = stream.content
    if (url.isNullOrBlank() || !url.startsWith("https://")) return null
    val mimeType = stream.format?.mimeType ?: fallbackMime
    return toStreamMap(
      url = url,
      mimeType = mimeType,
      bitrate = bitrate,
      itag = itag,
      contentLength = stream.itagItem?.contentLength,
      isAudioOnly = isAudioOnly,
      isOriginalTrack = isOriginalTrack,
      deliveryMethod = "PROGRESSIVE_HTTP"
    )
  }
  override fun definition() = ModuleDefinition {
    Name("NewPipeExtractor")
    AsyncFunction("resetExtractor").Coroutine<Unit> {
      withContext(Dispatchers.IO) {
        resetLocked()
      }
    }
    AsyncFunction("extractAudioStreams") Coroutine { videoId: String ->
      withContext(Dispatchers.IO) {
        if (!VIDEO_ID_REGEX.matches(videoId))
          throw CodedException("ERR_INVALID_VIDEO_ID", "Invalid video ID", null)
        if (isNetworkOffline()) throw NetworkOfflineException()
        val wakeLock =
          (appContext.reactContext?.getSystemService(Context.POWER_SERVICE) as? PowerManager)
            ?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PlayPal:NewPipeExtract")
            ?.apply {
              setReferenceCounted(false)
              acquire(45_000L)
            }
        try {
          ensureInitialized()
          val streamInfo = try {
            StreamInfo.getInfo(
              ServiceList.YouTube,
              "https://www.youtube.com/watch?v=$videoId"
            )
          } catch (err: CancellationException) {
            throw err
          } catch (err: Exception) {
            throw mapExtractorError(err)
          }
          val candidates = mutableListOf<Map<String, Any?>>()
          for (audioStream in streamInfo.audioStreams) {
            val isOriginal =
              audioStream.audioTrackType == null || audioStream.audioTrackType == AudioTrackType.ORIGINAL
            toProgressiveMap(
              stream = audioStream,
              itag = audioStream.itag,
              fallbackMime = "audio/mp4",
              bitrate = resolveAudioBitrate(audioStream),
              isAudioOnly = true,
              isOriginalTrack = isOriginal
            )?.let { candidates.add(it) }
          }
          for (videoStream in streamInfo.videoStreams) {
            val bitrate = if (videoStream.bitrate > 0) videoStream.bitrate else 256_000
            toProgressiveMap(
              stream = videoStream,
              itag = videoStream.itag,
              fallbackMime = "video/mp4",
              bitrate = bitrate,
              isAudioOnly = false,
              isOriginalTrack = true
            )?.let { candidates.add(it) }
          }
          val hlsUrl = streamInfo.hlsUrl
          if (!hlsUrl.isNullOrBlank() && hlsUrl.startsWith("https://")) {
            candidates.add(
              toStreamMap(
                url = hlsUrl,
                mimeType = "application/x-mpegURL",
                bitrate = 128_000,
                itag = 0,
                contentLength = null,
                isAudioOnly = false,
                isOriginalTrack = true,
                deliveryMethod = "HLS"
              )
            )
          }
          candidates
        } finally {
          releaseWakeLock(wakeLock)
        }
      }
    }
  }
}