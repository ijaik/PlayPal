import 'event-target-polyfill';
import 'web-streams-polyfill/polyfill';
import 'text-encoding-polyfill';
import 'react-native-url-polyfill/auto';

import { decode as base64Decode, encode as base64Encode } from 'base-64';
import * as Crypto from 'expo-crypto';

let polyfillsApplied = false;

/**
 * Installs runtime polyfills required by youtubei.js/react-native inside Hermes.
 * Must be imported once before any youtubei.js code executes.
 */
export function ensureYouTubePolyfills(): void {
  if (polyfillsApplied) {
    return;
  }
  polyfillsApplied = true;

  const g = globalThis as Record<string, unknown>;

  if (typeof g.btoa !== 'function') {
    g.btoa = base64Encode;
  }
  if (typeof g.atob !== 'function') {
    g.atob = base64Decode;
  }

  if (typeof g.CustomEvent !== 'function') {
    class PolyfillCustomEvent<T = unknown> extends Event {
      readonly detail: T | null;

      constructor(type: string, options?: CustomEventInit<T>) {
        super(type, options);
        this.detail = options?.detail ?? null;
      }
    }

    g.CustomEvent = PolyfillCustomEvent;
  }

  const existingCrypto = (g.crypto as Record<string, unknown> | undefined) ?? {};
  const existingSubtle = (existingCrypto.subtle as Record<string, unknown> | undefined) ?? {};

  if (typeof existingCrypto.getRandomValues !== 'function') {
    existingCrypto.getRandomValues = <T extends ArrayBufferView>(typedArray: T): T => {
      return Crypto.getRandomValues(
        typedArray as unknown as Parameters<typeof Crypto.getRandomValues>[0]
      ) as unknown as T;
    };
  }

  if (typeof existingCrypto.randomUUID !== 'function') {
    existingCrypto.randomUUID = () => Crypto.randomUUID();
  }

  if (typeof existingSubtle.digest !== 'function') {
    existingSubtle.digest = async (
      algorithm: string | { name?: string },
      data: BufferSource
    ): Promise<ArrayBuffer> => {
      const algName = (typeof algorithm === 'string' ? algorithm : algorithm?.name ?? 'SHA-1').toUpperCase();
      const algoMap: Record<string, Crypto.CryptoDigestAlgorithm> = {
        'SHA-1': Crypto.CryptoDigestAlgorithm.SHA1,
        'SHA1': Crypto.CryptoDigestAlgorithm.SHA1,
        'SHA-256': Crypto.CryptoDigestAlgorithm.SHA256,
        'SHA256': Crypto.CryptoDigestAlgorithm.SHA256,
        'SHA-384': Crypto.CryptoDigestAlgorithm.SHA384,
        'SHA-512': Crypto.CryptoDigestAlgorithm.SHA512,
      };
      const mapped = algoMap[algName] ?? Crypto.CryptoDigestAlgorithm.SHA1;
      return Crypto.digest(mapped, data);
    };
  }

  existingCrypto.subtle = existingSubtle;
  g.crypto = existingCrypto;

  // youtubei.js/react-native references window.crypto.getRandomValues in its uuidv4 fallback.
  if (typeof g.window === 'object' && g.window !== null) {
    const win = g.window as Record<string, unknown>;
    if (!win.crypto) {
      win.crypto = existingCrypto;
    }
  }
}

ensureYouTubePolyfills();
