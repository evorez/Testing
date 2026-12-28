/**
 * Minimal typings for asmcrypto.js (pure-JS AES-GCM + PBKDF2 used by
 * encrypted backups). Only the surface the app calls is declared;
 * the shapes were verified against the library's own test vectors.
 */
declare module 'asmcrypto.js' {
  export const AES_GCM: {
    encrypt(
      data: Uint8Array,
      key: Uint8Array,
      nonce: Uint8Array,
    ): Uint8Array;
    decrypt(
      data: Uint8Array,
      key: Uint8Array,
      nonce: Uint8Array,
    ): Uint8Array;
  };
  export function Pbkdf2HmacSha256(
    password: Uint8Array,
    salt: Uint8Array,
    iterations: number,
    length: number,
  ): Uint8Array;
  export function bytes_to_base64(bytes: Uint8Array): string;
  export function base64_to_bytes(b64: string): Uint8Array;
  export function bytes_to_hex(bytes: Uint8Array): string;
  export function hex_to_bytes(hex: string): Uint8Array;
}
