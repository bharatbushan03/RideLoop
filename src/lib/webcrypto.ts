import { sha256 } from '@noble/hashes/sha256';

type DigestData = ArrayBuffer | ArrayBufferView;

type CryptoWithSubtle = {
  getRandomValues?: <T extends ArrayBufferView | null>(array: T) => T;
  subtle?: {
    digest?: (algorithm: string | { name: string }, data: DigestData) => Promise<ArrayBuffer>;
  };
};

function asUint8Array(data: DigestData): Uint8Array {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }

  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

function ensureTextEncoder(): void {
  if (typeof TextEncoder !== 'undefined') {
    return;
  }

  class TextEncoderCompat {
    encode(input = ''): Uint8Array {
      const encoded = unescape(encodeURIComponent(input));
      const bytes = new Uint8Array(encoded.length);

      for (let index = 0; index < encoded.length; index += 1) {
        bytes[index] = encoded.charCodeAt(index);
      }

      return bytes;
    }
  }

  Object.defineProperty(globalThis, 'TextEncoder', {
    configurable: true,
    value: TextEncoderCompat,
    writable: true,
  });
}

function ensureBase64Helpers(): void {
  if (typeof globalThis.btoa !== 'function') {
    Object.defineProperty(globalThis, 'btoa', {
      configurable: true,
      value: (value: string) => {
        if (typeof Buffer !== 'undefined') {
          return Buffer.from(value, 'binary').toString('base64');
        }

        const bytes = new Uint8Array(value.length);
        for (let index = 0; index < value.length; index += 1) {
          bytes[index] = value.charCodeAt(index);
        }

        let output = '';
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

        for (let index = 0; index < bytes.length; index += 3) {
          const first = bytes[index] ?? 0;
          const second = bytes[index + 1] ?? 0;
          const third = bytes[index + 2] ?? 0;
          const chunk = (first << 16) | (second << 8) | third;

          output += alphabet[(chunk >> 18) & 63];
          output += alphabet[(chunk >> 12) & 63];
          output += index + 1 < bytes.length ? alphabet[(chunk >> 6) & 63] : '=';
          output += index + 2 < bytes.length ? alphabet[chunk & 63] : '=';
        }

        return output;
      },
      writable: true,
    });
  }

  if (typeof globalThis.atob !== 'function') {
    Object.defineProperty(globalThis, 'atob', {
      configurable: true,
      value: (value: string) => {
        if (typeof Buffer !== 'undefined') {
          return Buffer.from(value, 'base64').toString('binary');
        }

        const cleaned = value.replace(/\s+/g, '').replace(/[=]+$/, '');
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        const result: string[] = [];

        for (let index = 0; index < cleaned.length; index += 4) {
          const a = alphabet.indexOf(cleaned[index] ?? '');
          const b = alphabet.indexOf(cleaned[index + 1] ?? '');
          const c = alphabet.indexOf(cleaned[index + 2] ?? '');
          const d = alphabet.indexOf(cleaned[index + 3] ?? '');

          const byte1 = (a << 2) | (b >> 4);
          const byte2 = ((b & 15) << 4) | (c >> 2);
          const byte3 = ((c & 3) << 6) | d;

          result.push(String.fromCharCode(byte1, byte2, byte3));
        }

        return result.join('');
      },
      writable: true,
    });
  }
}

function ensureCrypto(): void {
  const existingCrypto = globalThis.crypto as CryptoWithSubtle | undefined;

  const fallbackCrypto: CryptoWithSubtle = {
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (!array) {
        return array;
      }

      const values = array as ArrayBufferView;
      for (let index = 0; index < values.byteLength; index += 1) {
        const view = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
        view[index] = Math.floor(Math.random() * 256);
      }
      return array;
    },
    subtle: {
      async digest(algorithm: string | { name: string }, data: DigestData): Promise<ArrayBuffer> {
        const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
        if (name.toUpperCase() !== 'SHA-256') {
          throw new Error(`Unsupported digest algorithm: ${name}`);
        }

        const hash = sha256(asUint8Array(data));
        const hashBytes = new Uint8Array(hash);
        return hashBytes.buffer.slice(
          hashBytes.byteOffset,
          hashBytes.byteOffset + hashBytes.byteLength,
        );
      },
    },
  };

  if (!existingCrypto) {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: fallbackCrypto,
      writable: true,
    });
    return;
  }

  Object.defineProperty(existingCrypto, 'getRandomValues', {
    configurable: true,
    value: existingCrypto.getRandomValues ?? fallbackCrypto.getRandomValues,
    writable: true,
  });

  if (!existingCrypto.subtle?.digest) {
    Object.defineProperty(existingCrypto, 'subtle', {
      configurable: true,
      value: fallbackCrypto.subtle,
      writable: true,
    });
  }
}

ensureTextEncoder();
ensureBase64Helpers();
ensureCrypto();
