package expo.modules.newpipeextractor
import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException
import java.io.IOException
import java.util.concurrent.TimeUnit
class OkHttpDownloader private constructor() : Downloader() {
  private val client: OkHttpClient = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(20, TimeUnit.SECONDS)
    .callTimeout(25, TimeUnit.SECONDS)
    .build()
  override fun execute(request: Request): Response {
    val httpMethod = request.httpMethod()
    val url = request.url()
    val headers = request.headers()
    val dataToSend = request.dataToSend()
    val requestBody = dataToSend?.toRequestBody(null)
      ?: if (httpMethod == "POST" || httpMethod == "PUT" || httpMethod == "PATCH") ByteArray(0).toRequestBody(null) else null
    val builder = okhttp3.Request.Builder()
      .method(httpMethod, requestBody)
      .url(url)
      .addHeader("User-Agent", USER_AGENT)
    for ((headerName, headerValueList) in headers) {
      builder.removeHeader(headerName)
      for (headerValue in headerValueList) {
        builder.addHeader(headerName, headerValue)
      }
    }
    client.newCall(builder.build()).execute().use { response ->
      if (response.code == 429) {
        throw ReCaptchaException("reCaptcha Challenge requested", url)
      }
      val body = response.body
      val responseBodyToReturn = if (body != null) {
        val source = body.source()
        if (source.request(MAX_RESPONSE_BYTES + 1L))
          throw IOException("Response body exceeded ${MAX_RESPONSE_BYTES} bytes")
        source.readUtf8()
      } else null
      val latestUrl = response.request.url.toString()
      return Response(
        response.code,
        response.message,
        response.headers.toMultimap(),
        responseBodyToReturn,
        latestUrl
      )
    }
  }
  companion object {
    private const val MAX_RESPONSE_BYTES = 4 * 1024 * 1024
    private const val USER_AGENT =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:153.0) Gecko/20100101 Firefox/153.0"
    @Volatile
    private var instance: OkHttpDownloader? = null
    fun getInstance(): OkHttpDownloader =
      instance ?: synchronized(this) {
        instance ?: OkHttpDownloader().also { instance = it }
      }
    fun resetInstance() {
      synchronized(this) {
        instance?.client?.dispatcher?.cancelAll()
        instance?.client?.connectionPool?.evictAll()
      }
    }
  }
}