// Per-task scan keys: long random secrets the Apple Shortcut sends as
// `Authorization: Bearer <key>` to mark that one task done.
//
// Keys have 256 bits of randomness, so a plain SHA-256 hash is enough to store
// them safely (slow hashes like bcrypt are for low-entropy human passwords).
// The "tf_scan_" prefix makes a leaked key easy to recognise.
import { createHash, randomBytes } from 'node:crypto';

const PREFIX = 'tf_scan_';

export const hashScanKey = (key) => createHash('sha256').update(key).digest('hex');

export function newScanKey() {
  const key = PREFIX + randomBytes(32).toString('base64url');
  return { key, hash: hashScanKey(key) };
}

export const looksLikeScanKey = (key) => typeof key === 'string' && key.startsWith(PREFIX) && key.length < 200;
