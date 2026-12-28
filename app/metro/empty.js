/**
 * Metro stub for Node-only modules that bundled code requires
 * behind runtime guards which never fire in Hermes.
 *
 * asmcrypto.js (encrypted backups) contains
 * `if (typeof process !== 'undefined') require('crypto')` for its
 * Node randomness path. Hermes has no `process`, so that branch
 * is dead on device — but Metro resolves every require statically
 * and fails the whole bundle without this stub. The backup code
 * uses globalThis.crypto.getRandomValues (Hermes) instead and
 * refuses to encrypt without a CSPRNG.
 */
module.exports = {};
