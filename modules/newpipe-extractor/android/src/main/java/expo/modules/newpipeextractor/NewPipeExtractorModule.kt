package expo.modules.newpipeextractor
import android.content.Context
import android.os.PowerManager
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.localization.ContentCountry
import org.schabi.newpipe.extractor.localization.Localization
import org.schabi.newpipe.extractor.stream.AudioStream
import org.schabi.newpipe.extractor.stream.AudioTrackType
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.Stream
import org.schabi.newpipe.extractor.stream.StreamInfo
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
    deliveryMethod: String,
    audioTrackId: String?
  ): Map<String, Any?> = mapOf(
    "url" to url,
    "mimeType" to mimeType,
    "bitrate" to bitrate,
    "itag" to itag,
    "contentLength" to contentLength?.takeIf { it > 0L }?.toDouble(),
    "isAudioOnly" to isAudioOnly,
    "isOriginalTrack" to isOriginalTrack,
    "deliveryMethod" to deliveryMethod,
    "audioTrackId" to audioTrackId
  )
  private fun toProgressiveMap(
    stream: Stream,
    itag: Int,
    fallbackMime: String,
    bitrate: Int,
    isAudioOnly: Boolean,
    isOriginalTrack: Boolean,
    audioTrackId: String?
  ): Map<String, Any?>? {
    if (stream.deliveryMethod != DeliveryMethod.PROGRESSIVE_HTTP || !stream.isUrl) {
      return null
    }
    val url = stream.content
    if (url.isNullOrBlank()) {
      return null
    }
    val mimeType = stream.format?.mimeType ?: fallbackMime
    return toStreamMap(
      url = url,
      mimeType = mimeType,
      bitrate = bitrate,
      itag = itag,
      contentLength = stream.itagItem?.contentLength,
      isAudioOnly = isAudioOnly,
      isOriginalTrack = isOriginalTrack,
      deliveryMethod = "PROGRESSIVE_HTTP",
      audioTrackId = audioTrackId
    )
  }
  override fun definition() = ModuleDefinition {
    Name("NewPipeExtractor")
    AsyncFunction("extractAudioStreams") Coroutine { videoId: String ->
      withContext(Dispatchers.IO) {
        val wakeLock =
          (appContext.reactContext?.getSystemService(Context.POWER_SERVICE) as? PowerManager)
            ?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PlayPal:NewPipeExtract")
            ?.apply {
              setReferenceCounted(false)
              acquire(15_000L)
            }
        try {
          ensureInitialized()
          val streamInfo = StreamInfo.getInfo(
            ServiceList.YouTube,
            "https://www.youtube.com/watch?v=$videoId"
          )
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
              isOriginalTrack = isOriginal,
              audioTrackId = audioStream.audioTrackId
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
              isOriginalTrack = true,
              audioTrackId = null
            )?.let { candidates.add(it) }
          }
          val hlsUrl = streamInfo.hlsUrl
          if (!hlsUrl.isNullOrBlank()) {
            candidates.add(
              toStreamMap(
                url = hlsUrl,
                mimeType = "application/x-mpegURL",
                bitrate = 128_000,
                itag = 0,
                contentLength = null,
                isAudioOnly = false,
                isOriginalTrack = true,
                deliveryMethod = "HLS",
                audioTrackId = null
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
