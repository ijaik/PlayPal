import * as Crypto from 'expo-crypto';
let polyfillsApplied = false;
function ensureYouTubePolyfills(): void {
  if (polyfillsApplied) {
    return;
  }
  polyfillsApplied = true;
  const g = globalThis as Record<string, unknown>;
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
}
ensureYouTubePolyfills();