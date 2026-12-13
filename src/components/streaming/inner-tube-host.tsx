import { Asset } from "expo-asset";
import innertubeAsset from "../../../assets/innertube-webview.txt";
import { fetch as expoFetch } from "expo/fetch";
import { File } from "expo-file-system";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import {
  setInnerTubeHost,
  setInnerTubeWarm,
  type InnerTubeStream,
} from "@/services/streaming/engines/innerTube";
const REQUEST_TIMEOUT_MS = 8000;
const INTERPRETER_MAX_BYTES = 4 * 1024 * 1024;
const MESSAGE_MAX_CHARS = 256 * 1024;
const GENERATE_IT_URL = "https://jnn-pa.googleapis.com/v1/GenerateIT";
const GOOG_API_KEY = "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw";
const ALLOWED_INTERPRETER_HOSTS = [
  "www.google.com",
  "google.com",
  "jnn-pa.googleapis.com",
];
type PendingHostCall = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};
function buildHtml(bundle: string): string {
  return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body>
<script>${bundle}</script>
</body></html>`;
}
function timeoutSignal(ms: number): {
  signal: AbortSignal;
  dispose: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, dispose: () => clearTimeout(timer) };
}
function isAllowedInterpreterUrl(rawUrl: string): URL | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return null;
    if (!ALLOWED_INTERPRETER_HOSTS.includes(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}
function isInnerTubeStream(value: unknown): value is InnerTubeStream {
  if (!value || typeof value !== "object") return false;
  const stream = value as Record<string, unknown>;
  return (
    typeof stream.url === "string" &&
    stream.url.startsWith("https://") &&
    typeof stream.mimeType === "string" &&
    stream.mimeType.startsWith("audio/") &&
    typeof stream.bitrate === "number" &&
    typeof stream.expiresAt === "number"
  );
}
export function InnerTubeHost() {
  const webRef = useRef<ComponentRef<typeof WebView>>(null);
  const calls = useRef(new Map<number, PendingHostCall>());
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const asset = Asset.fromModule(innertubeAsset);
        await asset.downloadAsync();
        const uri = asset.localUri;
        if (!uri) return;
        const bundle = await new File(uri).text();
        if (active) setHtml(buildHtml(bundle));
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, []);
  const inject = (code: string) => {
    webRef.current?.injectJavaScript(`${code};true;`);
  };
  useEffect(() => {
    if (!html) return;
    const timer = setTimeout(() => {
      inject(
        "window.PlayPalInnerTube && window.PlayPalInnerTube.warmup && window.PlayPalInnerTube.warmup()",
      );
    }, 1200);
    return () => clearTimeout(timer);
  }, [html]);
  useEffect(() => {
    if (!html) return;
    const pendingCalls = calls.current;
    setInnerTubeHost({
      request: (videoId) =>
        new Promise<InnerTubeStream | null>((resolve, reject) => {
          const id = Date.now() + Math.floor(Math.random() * 1000);
          const timer = setTimeout(() => {
            calls.current.delete(id);
            reject(new Error("InnerTube request timed out"));
          }, REQUEST_TIMEOUT_MS);
          calls.current.set(id, {
            resolve: (value) => resolve(value as InnerTubeStream),
            reject,
            timer,
          });
          inject(
            `window.PlayPalInnerTube && window.PlayPalInnerTube.resolve(${JSON.stringify(videoId)}, ${id})`,
          );
        }),
    });
    return () => {
      setInnerTubeHost(null);
      for (const call of pendingCalls.values()) {
        clearTimeout(call.timer);
        call.reject(new Error("InnerTube host unmounted"));
      }
      pendingCalls.clear();
    };
  }, [html]);
  const handleInterpreter = async (id: number, rawUrl: unknown) => {
    const url =
      typeof rawUrl === "string" ? isAllowedInterpreterUrl(rawUrl) : null;
    if (!url) {
      inject(
        `window.PlayPalInnerTube.deliver(${id}, false, "Blocked interpreter URL")`,
      );
      return;
    }
    const { signal, dispose } = timeoutSignal(6000);
    try {
      const response = await expoFetch(url.toString(), { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = (
        response.headers.get("content-type") || ""
      ).toLowerCase();
      if (!/javascript|ecmascript/.test(contentType))
        throw new Error("Bad interpreter type");
      const length = Number(response.headers.get("content-length") || 0);
      if (length > INTERPRETER_MAX_BYTES)
        throw new Error("Interpreter too large");
      const script = await response.text();
      if (script.length > INTERPRETER_MAX_BYTES)
        throw new Error("Interpreter too large");
      inject(
        `window.PlayPalInnerTube.deliver(${id}, true, ${JSON.stringify(script)})`,
      );
    } catch (err) {
      const message = String(
        (err as Error)?.message || "Interpreter fetch failed",
      );
      inject(
        `window.PlayPalInnerTube.deliver(${id}, false, ${JSON.stringify(message)})`,
      );
    } finally {
      dispose();
    }
  };
  const handleGenerateIT = async (id: number, body: unknown) => {
    if (
      !Array.isArray(body) ||
      body.length !== 2 ||
      typeof body[0] !== "string"
    ) {
      inject(
        `window.PlayPalInnerTube.deliver(${id}, false, "Bad GenerateIT body")`,
      );
      return;
    }
    const { signal, dispose } = timeoutSignal(6000);
    try {
      const response = await expoFetch(GENERATE_IT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json+protobuf",
          "x-goog-api-key": GOOG_API_KEY,
          "x-user-agent": "grpc-web-javascript/0.1",
        },
        body: JSON.stringify(body),
        signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.text();
      if (json.length > MESSAGE_MAX_CHARS)
        throw new Error("GenerateIT response too large");
      const parsed: unknown = JSON.parse(json);
      inject(
        `window.PlayPalInnerTube.deliver(${id}, true, ${JSON.stringify(parsed)})`,
      );
    } catch {
      inject(
        `window.PlayPalInnerTube.deliver(${id}, false, "GenerateIT failed")`,
      );
    } finally {
      dispose();
    }
  };
  const onMessage = (event: WebViewMessageEvent) => {
    const raw = event.nativeEvent.data;
    if (!raw || raw.length > MESSAGE_MAX_CHARS) return;
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = message.type;
    if (type === "interpreter" && typeof message.id === "number") {
      void handleInterpreter(message.id, message.url);
      return;
    }
    if (type === "generateIT" && typeof message.id === "number") {
      void handleGenerateIT(message.id, message.body);
      return;
    }
    if (type === "warm") {
      setInnerTubeWarm(true);
      return;
    }
    if (
      (type === "result" || type === "error") &&
      typeof message.id === "number"
    ) {
      const call = calls.current.get(message.id);
      if (!call) return;
      calls.current.delete(message.id);
      clearTimeout(call.timer);
      if (type === "result" && isInnerTubeStream(message.payload)) {
        call.resolve(message.payload);
      } else {
        call.reject(new Error(String(message.message || "InnerTube failed")));
      }
    }
  };
  if (!html) return <View />;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        left: -10,
        top: -10,
        width: 2,
        height: 2,
        opacity: 0.01,
      }}
    >
      <WebView
        ref={webRef}
        source={{ html, baseUrl: "https://www.youtube.com" }}
        originWhitelist={["about:blank", "https://www.youtube.com", "data:*"]}
        onShouldStartLoadWithRequest={(request: { url: string }) =>
          request.url === "about:blank" ||
          request.url.startsWith("data:") ||
          request.url.startsWith("https://www.youtube.com")
        }
        onMessage={onMessage}
        onRenderProcessGone={() => {
          setInnerTubeWarm(false);
          for (const call of calls.current.values()) {
            clearTimeout(call.timer);
            call.reject(new Error("InnerTube renderer crashed"));
          }
          calls.current.clear();
        }}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        androidLayerType="software"
        style={{ width: 2, height: 2, opacity: 0.01 }}
      />
    </View>
  );
}
