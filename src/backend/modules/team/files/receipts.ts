/**
 * Qui a reçu quoi (D-1043). Chaque ordinateur dépose, à côté des fichiers d'un projet, la liste des anciennes versions qu'il garde chez lui. Quand
 * tous ceux qui lisent le projet en ont une, elle peut quitter l'endroit où l'équipe échange ; dès qu'un seul ne l'a plus, ou qu'un nouveau
 * arrive, un ordinateur qui l'a la redépose.
 *
 * Ces listes ne prouvent rien : tout détenteur de la clé du projet peut en écrire une. Une liste fausse ne fait donc rien perdre : celui à qui un
 * fichier manque le demande (`TeamFiles.ask`), et une demande l'emporte sur toutes les listes.
 */
import { createHash } from 'node:crypto';
import type { TeamTransport } from '../../../../core/contracts/team';
import { closeContent, contentName, openNote, type ContentPlace } from '../keys/content';
import type { FileScope } from './files';

export const RECEIPT_TIMES = {
  /** Une liste lue sert ce temps-là, tant que sa taille ne change pas. */
  againMs: 3600_000,
  /** Fichier à redéposer : le premier désigné s'en charge ; chacun des suivants attend un tour de plus. */
  turnMs: 10 * 60_000,
};
const VERSION = 1;
const PRINT_BYTES = 16;
/** Bien en dessous de ce qu'accepte l'endroit des échanges. */
const MOST = 250_000;

const placeOf = ({ teamId, scope }: FileScope, deviceId: string): ContentPlace => ({ teamId, scope, sha256: createHash('sha256').update(`project-os/team-files-held/1\n${deviceId}`).digest('hex') });
const print = (sha256: string): string => sha256.slice(0, PRINT_BYTES * 2);
const byKey = (scope: FileScope): FileScope['keys'] => [...(scope.current ? [scope.current] : []), ...scope.keys.filter((k) => k.keyId !== scope.current?.keyId).reverse()];

/** Ce que les autres ont, dans une portée. */
export interface HeldByOthers {
  /** Tous l'ont, et il y en a au moins un. */
  all(sha256: string): boolean;
  /** Tours à laisser passer avant de redéposer ce fichier : zéro pour le premier désigné. */
  rank(sha256: string): number;
}

export class FileReceipts {
  private readonly read_ = new Map<string, { size: number; at: number; held: ReadonlySet<string> | null }>();
  /** Dernière liste d'ici, par portée. */
  private readonly told = new Map<string, string>();

  /** `there` : noms déposés dans la portée, et leur taille. */
  async others(transport: TeamTransport, signal: AbortSignal, scope: FileScope, there: ReadonlyMap<string, number>): Promise<HeldByOthers> {
    const lists = new Map<string, ReadonlySet<string>>();
    for (const deviceId of scope.others) {
      // Après un changement de clé, la liste d'avant vaut jusqu'à la suivante.
      for (const { key } of byKey(scope)) {
        const place = placeOf(scope, deviceId);
        const name = contentName(place, key);
        const size = there.get(name);
        if (size === undefined) continue;
        const held = await this.list(transport, signal, scope, { place, name, key, size });
        if (held === null) continue;
        lists.set(deviceId, held);
        break;
      }
    }
    return {
      all: (sha256) => scope.others.length > 0 && scope.others.every((id) => lists.get(id)?.has(print(sha256)) === true),
      rank: (sha256) => {
        const turn = (id: string): string => createHash('sha256').update(`${sha256} ${id}`).digest('hex');
        const mine = turn(scope.self);
        return [...lists].filter(([id, held]) => held.has(print(sha256)) && turn(id) < mine).length;
      },
    };
  }

  private async list(transport: TeamTransport, signal: AbortSignal, scope: FileScope, at: { place: ContentPlace; name: string; key: Uint8Array; size: number }): Promise<ReadonlySet<string> | null> {
    const id = `${scope.key} ${at.name}`;
    const known = this.read_.get(id);
    if (known && known.size === at.size && Date.now() - known.at < RECEIPT_TIMES.againMs) return known.held;
    let held = null as Set<string> | null;
    try {
      await transport.getBlob({ scope: scope.key, kind: 'file', name: at.name }, signal, (closed) => {
        const bytes = openNote(at.place, at.key, closed);
        if (bytes === null || bytes[0] !== VERSION || (bytes.length - 1) % PRINT_BYTES !== 0) return false;
        held = new Set();
        for (let i = 1; i < bytes.length; i += PRINT_BYTES) held.add(bytes.subarray(i, i + PRINT_BYTES).toString('hex'));
        return true;
      });
    } catch {
      signal.throwIfAborted();
      // Illisible à cet instant : comme absente. Rien ne quitte l'endroit des échanges sur un doute.
      return null;
    }
    this.read_.set(id, { size: at.size, at: Date.now(), held });
    return held;
  }

  /** Dit ce que cet ordinateur garde. */
  async tell(transport: TeamTransport, signal: AbortSignal, scope: FileScope, there: ReadonlyMap<string, number>, contents: readonly string[]): Promise<void> {
    const { current } = scope;
    if (current === null) return;
    const place = placeOf(scope, scope.self);
    const name = contentName(place, current.key);
    if (contents.length === 0 && !there.has(name)) return;
    const prints = [...new Set(contents.map(print))].sort().slice(0, MOST);
    const text = `${name} ${createHash('sha256').update(prints.join('')).digest('hex')}`;
    if (this.told.get(scope.key) !== text || !there.has(name)) {
      await transport.putBlob({ scope: scope.key, kind: 'file', name }, closeContent(place, current.key, Buffer.concat([Buffer.from([VERSION]), Buffer.from(prints.join(''), 'hex')])), signal);
      this.told.set(scope.key, text);
    }
    for (const { keyId, key } of scope.keys) {
      const before = contentName(place, key);
      if (keyId !== current.keyId && there.has(before)) await transport.removeBlob({ scope: scope.key, kind: 'file', name: before }, signal);
    }
  }
}
