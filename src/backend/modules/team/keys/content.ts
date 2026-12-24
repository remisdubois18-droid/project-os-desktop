/**
 * Contenu qui voyage à côté des lots (D-532, D-533) : un texte trop long pour une case, ou un morceau de fichier (D-538). Fermé avec la clé de la portée du lot qui
 * le cite (AES-256-GCM), sous un nom que seuls les détenteurs de cette clé relient à lui.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { teamScopeKey, type TeamScope } from '../../../../core/contracts/team';
import { canonicalJson } from '../../../../core/domain/canonical';

export interface ContentPlace {
  teamId: string;
  scope: TeamScope;
  /** Empreinte du contenu en clair, celle que cite le lot. */
  sha256: string;
  /** Morceau d'un fichier : son rang et leur nombre. Absent : le contenu entier. */
  part?: { n: number; of: number };
}

const boundTo = ({ teamId, scope, sha256, part }: ContentPlace): Buffer => Buffer.from(`project-os/team-content/1\n${canonicalJson({ teamId, scope: teamScopeKey(scope), sha256, ...(part ? { part: `${part.n}/${part.of}` } : {}) })}`, 'utf8');

/** Le nom ne dit rien : l'empreinte en clair laisserait vérifier qu'un contenu connu y est. */
export const contentName = (at: ContentPlace, key: Uint8Array): string => createHmac('sha256', key).update(boundTo(at)).digest('hex');

export function closeContent(at: ContentPlace, key: Uint8Array, bytes: Uint8Array): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(boundTo(at));
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}

/** `null` : autre clé, contenu abîmé, ou pas celui que le lot cite. L'empreinte d'un morceau ne se contrôle qu'une fois le fichier entier. */
export function openContent(at: ContentPlace, key: Uint8Array, closed: Uint8Array): Buffer | null {
  const bytes = openNote(at, key, closed);
  return bytes !== null && (at.part || createHash('sha256').update(bytes).digest('hex') === at.sha256) ? bytes : null;
}

/** Contenu qui change sous le même nom, connu d'avance de ceux qui le cherchent : rien n'y garantit ce qu'il dit. */
export const notePlace = (teamId: string, what: string, deviceId: string): ContentPlace => ({ teamId, scope: { kind: 'team' }, sha256: createHash('sha256').update(`project-os/team-note/1\n${what}\n${deviceId}`).digest('hex') });

export function openNote(at: ContentPlace, key: Uint8Array, closed: Uint8Array): Buffer | null {
  if (closed.byteLength < 28) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, closed.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(boundTo(at));
    decipher.setAuthTag(closed.subarray(12, 28));
    return Buffer.concat([decipher.update(closed.subarray(28)), decipher.final()]);
  } catch {
    return null;
  }
}
