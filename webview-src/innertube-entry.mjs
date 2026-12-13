import { Innertube, Platform } from "youtubei.js/web.bundle";
import { BotGuardClient, getChallenge } from "bgutils-js/botguard";
import { WebPoMinter } from "bgutils-js/webpo";
const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
Platform.shim.eval = async (data) => new Function(data.output)();
let messageSeq = 0;
const pendingHost = new Map();
function post(message) {
  try {
    window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  } catch {}
}
function askHost(type, payload, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const id = ++messageSeq;
    const timer = setTimeout(() => {
      pendingHost.delete(id);
      reject(new Error(`${type} timed out`));
    }, timeoutMs);
    pendingHost.set(id, { resolve, reject, timer });
    post({ type, id, ...payload });
  });
}
let botguardPromise = null;
let botguardExpiresAt = 0;
async function getMinter() {
  if (botguardPromise && Date.now() < botguardExpiresAt) return botguardPromise;
  botguardExpiresAt = Date.now() + TOKEN_TTL_MS;
  botguardPromise = (async () => {
    const challenge = await getChallenge({
      requestKey: REQUEST_KEY,
      fetchFunction: fetch,
    });
    const interpreterUrl =
      challenge.interpreterUrl
        ?.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
    if (!interpreterUrl) throw new Error("BotGuard interpreter URL is missing");
    const interpreterScript = await askHost("fetchInterpreter", {
      url: `https:${interpreterUrl}`,
    });
    new Function(interpreterScript)();
    const client = await BotGuardClient.create({
      program: challenge.program,
      globalName: challenge.globalName,
      globalObject: globalThis,
    });
    const webPoSignalOutput = [];
    const botguardResponse = await client.snapshot({ webPoSignalOutput });
    const integrity = await askHost("generateIT", {
      body: [REQUEST_KEY, botguardResponse],
    });
    if (!Array.isArray(integrity) || !integrity[0]) {
      throw new Error("GenerateIT returned no integrity token");
    }
    const [
      integrityToken,
      estimatedTtlSecs,
      mintRefreshThreshold,
      websafeFallbackToken,
    ] = integrity;
    const minter = await WebPoMinter.create(
      {
        integrityToken,
        estimatedTtlSecs,
        mintRefreshThreshold,
        websafeFallbackToken,
      },
      webPoSignalOutput,
    );
    return minter;
  })().catch((err) => {
    botguardPromise = null;
    botguardExpiresAt = 0;
    throw err;
  });
  return botguardPromise;
}
let visitorDataCache = null;
async function getVisitorData() {
  if (visitorDataCache) return visitorDataCache;
  const session = await Innertube.create({
    retrieve_player: false,
    generate_session_locally: true,
  });
  const client = session.session.context.client;
  visitorDataCache = client.visitorData || client.visitor_data;
  if (!visitorDataCache) throw new Error("No visitor data");
  return visitorDataCache;
}
async function resolveVideo(videoId) {
  const minter = await getMinter();
  const visitorData = await getVisitorData();
  const contentToken = await minter.mintAsWebsafeString(videoId);
  const streamingToken = await minter.mintAsWebsafeString(visitorData);
  const yt = await Innertube.create({
    visitor_data: visitorData,
    po_token: contentToken,
    retrieve_player: true,
    generate_session_locally: true,
  });
  const info = await yt.getInfo(videoId);
  const format = info.chooseFormat({ type: "audio", quality: "best" });
  if (!format) throw new Error("No audio format in the player response");
  const deciphered = await format.decipher(yt.session.player);
  if (!deciphered) throw new Error("Decipher returned no URL");
  const url = `${deciphered}${deciphered.includes("?") ? "&" : "?"}pot=${encodeURIComponent(
    streamingToken,
  )}`;
  return {
    url,
    mimeType: format.mime_type || "audio/mp4",
    bitrate: format.bitrate || 128000,
    expiresAt: Date.now() + 4 * 60 * 60 * 1000,
  };
}
window.PlayPalInnerTube = {
  deliver(id, ok, data) {
    const entry = pendingHost.get(id);
    if (!entry) return;
    pendingHost.delete(id);
    clearTimeout(entry.timer);
    if (ok) entry.resolve(data);
    else entry.reject(new Error(String(data || "Host request failed")));
  },
  async resolve(videoId, requestId) {
    try {
      const result = await resolveVideo(videoId);
      post({ type: "result", id: requestId, payload: result });
    } catch (err) {
      post({
        type: "error",
        id: requestId,
        message: String((err && err.message) || err),
      });
    }
  },
  async warmup() {
    try {
      await getMinter();
      post({ type: "warm" });
    } catch {}
  },
};
post({ type: "ready" });
