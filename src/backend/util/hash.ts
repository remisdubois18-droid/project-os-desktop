import { createHash } from 'node:crypto';
import { canonicalJson } from '../../core/domain/canonical';

export function sha256(text: string | Uint8Array): string {
  return createHash('sha256').update(text).digest('hex');
}

export function checksumOf(value: unknown): string {
  return sha256(canonicalJson(value));
}
