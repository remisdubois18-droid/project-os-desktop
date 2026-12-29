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
  /** Ancienne version qui manque ici : avant de la demander, malgré les listes. */
  askMs: 10 * 60_000,
};
const VERSION = 1;
const PRINT_BYTES = 16;
/** Bien en dessous de ce qu'accepte l'endroit des échanges. */
const MOST = 250_000;

const placeOf = ({ teamId, scope }: FileScope, deviceId: string): ContentPlace => ({ teamId, scope, sha256: createHash('sha256').update(`project-os/team-files-held/1\n${deviceId}`).digest('hex') });
/** Ce qui tient lieu d'empreinte à la liste d'un ordinateur. */
export const receiptMark = (scope: FileScope): string => placeOf(scope, scope.self).sha256;
/** Noms des listes de ces ordinateurs, sous toutes les clés : elles ne suivent pas l'équipe à une autre place, où chacun redit ce qu'il a. */
export const receiptNames = (scope: FileScope, devices: readonly string[]): string[] => devices.flatMap((id) => scope.keys.map(({ key }) => contentName(placeOf(scope, id), key)));
const print = (sha256: string): string => sha256.slice(0, PRINT_BYTES * 2);
const byKey = (scope: FileScope): FileScope['keys'] => [...(scope.current ? [scope.current] : []), ...scope.keys.filter((k) => k.keyId !== scope.current?.keyId).reverse()];

/** Ce que les autres ont, dans une portée. */
export interface HeldByOthers {
  /** `all` : tous l'ont, et il y en a au moins un. `unsure` : une liste ne se lit pas à cet instant ; rien ne se décide. */
  state(sha256: string): 'all' | 'missing' | 'unsure';
  /** Tours à laisser passer avant de redéposer ce fichier : zéro pour le premier désigné. */
  rank(sha256: string): number;
}

export class FileReceipts {
  /** Dernière liste lue de chaque ordinateur, par portée. */
  private readonly read_ = new Map<string, { name: string; size: number; at: number; held: ReadonlySet<string> }>();
  /** Dernière liste d'ici, par portée. */
  private readonly told = new Map<string, string>();

  /** `there` : noms déposés dans la portée, et leur taille. */
  async others(transport: TeamTransport, signal: AbortSignal, scope: FileScope, there: ReadonlyMap<string, number>): Promise<HeldByOthers> {
    const lists = new Map<string, ReadonlySet<string>>();
    const unread = new Set<string>();
    for (const deviceId of scope.others) {
      const id = `${scope.key} ${deviceId}`;
      const place = placeOf(scope, deviceId);
      // Après un changement de clé, la liste d'avant vaut jusqu'à la suivante.
      const at = byKey(scope).map(({ key }) => ({ key, name: contentName(place, key) })).find(({ name }) => there.has(name));
      const known = this.read_.get(id);
      const isFresh = known !== undefined && Date.now() - known.at < RECEIPT_TIMES.againMs;
      let held = known?.held ?? null;
      if (at === undefined) {
        // Un dossier refusé un instant ne se voit pas dans la liste des noms : ce qui en a été lu il y a peu vaut encore.
        if (!isFresh) continue;
      } else if (!isFresh || known.name !== at.name || known.size !== there.get(at.name)) {
        const now = await this.list(transport, signal, scope, { place, ...at });
        if (now !== null) this.read_.set(id, { name: at.name, size: there.get(at.name)!, at: Date.now(), held: now });
        held = now ?? held;
      }
      if (held === null) unread.add(deviceId);
      else lists.set(deviceId, held);
    }
    return {
      state: (sha256) => {
        const lacking = scope.others.filter((id) => lists.get(id)?.has(print(sha256)) !== true);
        if (lacking.length === 0) return scope.others.length > 0 ? 'all' : 'missing';
        return lacking.every((id) => unread.has(id)) ? 'unsure' : 'missing';
      },
      rank: (sha256) => {
        const turn = (id: string): string => createHash('sha256').update(`${sha256} ${id}`).digest('hex');
        const mine = turn(scope.self);
        return [...lists].filter(([id, held]) => held.has(print(sha256)) && turn(id) < mine).length;
      },
    };
  }

  /** `null` : illisible à cet instant. */
  private async list(transport: TeamTransport, signal: AbortSignal, scope: FileScope, at: { place: ContentPlace; name: string; key: Uint8Array }): Promise<ReadonlySet<string> | null> {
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
      return null;
    }
    return held;
  }

  /** Dit ce que cet ordinateur garde. `note` : le nom de la liste, avant qu'elle ne soit déposée. */
  async tell(transport: TeamTransport, signal: AbortSignal, scope: FileScope, there: ReadonlyMap<string, number>, contents: readonly string[], note: (name: string) => Promise<void>): Promise<void> {
    const { current } = scope;
    if (current === null) return;
    const place = placeOf(scope, scope.self);
    const name = contentName(place, current.key);
    // Plus rien à dire, mais une liste d'avant le dit encore : elle est remplacée.
    if (contents.length === 0 && !receiptNames(scope, [scope.self]).some((n) => there.has(n))) return;
    const prints = [...new Set(contents.map(print))].sort().slice(0, MOST);
    const text = `${name} ${createHash('sha256').update(prints.join('')).digest('hex')}`;
    if (this.told.get(scope.key) !== text || !there.has(name)) {
      await note(name);
      await transport.putBlob({ scope: scope.key, kind: 'file', name }, closeContent(place, current.key, Buffer.concat([Buffer.from([VERSION]), Buffer.from(prints.join(''), 'hex')])), signal);
      this.told.set(scope.key, text);
    }
    for (const { keyId, key } of scope.keys) {
      const before = contentName(place, key);
      if (keyId !== current.keyId && there.has(before)) await transport.removeBlob({ scope: scope.key, kind: 'file', name: before }, signal);
    }
  }
}
