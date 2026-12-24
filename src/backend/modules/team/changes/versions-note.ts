/** Note où un ordinateur dépose les versions de lots qu'il tient, quand d'autres en citent une différente (`shareVersions`). */
import { z } from 'zod';
import { teamSealSchema } from '../../../../core/contracts/team';
import type { ReadEnvelope } from '../keys/envelope';

/** Note où un ordinateur dépose ses versions de lots contestés (`shareVersions`). */
export const VERSIONS = 'versions';
export const VERSIONS_LIMITS = { most: 50 };
const VERSIONS_BYTES = 8 * 1024 * 1024;

/** Scellés d'une note de `shareVersions` ; vide : illisible, ou rien d'utile. */
export function sealsIn(note: Buffer | null): ReadEnvelope['seal'][] {
  if (note === null || note.byteLength > VERSIONS_BYTES) return [];
  try {
    return z.array(teamSealSchema).max(VERSIONS_LIMITS.most).parse(JSON.parse(note.toString('utf8')));
  } catch {
    return [];
  }
}
