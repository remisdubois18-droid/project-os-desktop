/**
 * Passage des changements par un dossier partagé (D-534). Tout accès au dossier passe par le programme à part (`backend/shared`, D-490) :
 * un serveur muet ne fige jamais l'application, et le geste est refusé avec sa raison (`teamFolderCause`).
 *
 * Le transport ne juge ni l'auteur, ni la suite, ni le droit : c'est au poste qui reçoit. Il écarte seulement un fichier abîmé, coupé ou
 * changé de place. Les envois passent par le dossier de passage de l'Espace de travail : le programme à part ne reçoit que des fichiers déjà
 * chiffrés et des fiches sans contenu.
 */
import { open, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PosError } from '../../../../../core/contracts/errors';
import type { TeamBlobRef, TeamHead, TeamSeen, TeamTransport } from '../../../../../core/contracts/team';
import { awayFromQueue, inBackground } from '../../../../shared/call-place';
import { sharedFolders, type SharedFolders } from '../../../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../../../shared/gestures';
import { locationOf } from '../../../../shared/location';
import { SHARED_FOLDER_RULES } from '../../../../shared/rules';
import { withPassage } from '../../../../workspace/passage';
import { teamFolderCause, teamFolderRefusal } from './causes';
import {
  blobFile, BLOBS_DIR, cut, digest, FOLDER_LIMITS, headText, isBlobName, isDeviceId, isScope, lastStretch, openContainer, packContainer, parseHead, parseReceived,
  receivedText, runName, runsOf, TEAM_DIR, type Head, type HeadScope, type Received, type Run, type SnapshotInfo,
} from './layout';

/** Rythme de l'écoute ; les essais le raccourcissent. */
export const TEAM_WATCH = { everyMs: 10_000 };

export interface TeamFolderOptions {
  /** Dossier choisi par la personne, et son chemin réel. */
  folder: string;
  real: string;
  teamId: string;
  deviceId: string;
  /** Espace de travail ouvert : son dossier de passage sert aux envois. */
  workspace: string;
  /** Avant chaque écriture : l'Espace de travail est ouvert, et n'a pas été repris ailleurs (`FolderAccess.requireOwned`). */
  requireOwned: () => void;
  shared?: SharedFolders;
}

/** Ce qu'on sait d'un ordinateur par ses fiches. */
export interface DeviceSigns {
  deviceId: string;
  /** Dernière fois qu'il a dit ce qu'il a reçu (ms, horloge du serveur) ; `null` : jamais. */
  lastSign: number | null;
  scopes: Record<string, HeadScope>;
  received: Received;
}

/** Instantanés et ménage : ce dont une équipe a besoin en plus du contrat `TeamTransport`. */
export interface TeamHousekeeping {
  /** Dit aux autres les lots appliqués ici, dans toutes les portées. Aussi un signe de vie : au moins une fois par jour. */
  acknowledge(received: Received, signal: AbortSignal): Promise<void>;
  overview(signal: AbortSignal): Promise<DeviceSigns[]>;
  /** Dépose un instantané chiffré et signé ; `seen` : ce qu'il contient, les lots de cet ordinateur compris. Les deux derniers sont gardés. */
  putSnapshot(scope: string, seen: TeamSeen, bytes: Uint8Array, signal: AbortSignal): Promise<SnapshotInfo>;
  /** `null` : retiré depuis, ou abîmé ; en prendre un autre. */
  getSnapshot(deviceId: string, scope: string, name: string, signal: AbortSignal): Promise<Uint8Array | null>;
  /** Retire les lots de **cet** ordinateur jusqu'à `upTo` ; le dernier reste toujours. Rend le premier numéro encore là (0 : aucun lot). */
  retire(scope: string, upTo: number, signal: AbortSignal): Promise<number>;
  /** Retire un contenu que cet ordinateur a déposé. `false` : il est tenu, à refaire. */
  dropBlob(ref: TeamBlobRef, signal: AbortSignal): Promise<boolean>;
}

const emptyScope = (): HeadScope => ({ first: 0, seq: 0, sha256: null, snapshots: [] });
const conflict = (message: string, details: object): PosError => new PosError('CONFLICT', message, details);
const isUnfit = (e: unknown): boolean => PosError.is(e) && e.code === 'VALIDATION';

export class FolderTransport implements TeamTransport, TeamHousekeeping {
  private readonly shared: SharedFolders;
  /** Dernière fiche lue de chaque ordinateur, tant qu'elle ne change pas. */
  private readonly heads_ = new Map<string, { stamp: string; at: number; head: Head | null }>();
  /** Fiche de cet ordinateur, contrôlée avec ses fichiers ; `null` : à refaire avant d'écrire. */
  private mine: Head | null = null;
  /** Plus haut numéro de fiche essayé : une fiche plus basse sur le serveur est une ancienne, à remettre à jour. */
  private tried = 0;
  /** Écritures de cet ordinateur, l'une après l'autre. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: TeamFolderOptions) {
    if (!isDeviceId(o.deviceId) || !isDeviceId(o.teamId)) throw new PosError('VALIDATION', 'Identifiant d’équipe ou d’ordinateur invalide.');
    this.shared = o.shared ?? sharedFolders;
  }

  /* ------------------------------------------------------------------ Contrat */

  heads(signal: AbortSignal): Promise<TeamHead[]> {
    return this.call(signal, async () => {
      await this.refresh(signal);
      const own = this.heads_.get(this.o.deviceId)?.head ?? null;
      // Première fois, fiche perdue, ou ancienne fiche remise par une écriture restée en suspens.
      if (this.mine === null || (own?.n ?? 0) < this.tried) await this.alone(() => this.settleOwn(signal, true));
      const all = [...this.heads_.entries()].map(([deviceId, { head }]) => ({ deviceId, scopes: deviceId === this.o.deviceId ? this.mine?.scopes : head?.scopes }));
      if (!this.heads_.has(this.o.deviceId) && this.mine !== null) all.push({ deviceId: this.o.deviceId, scopes: this.mine.scopes });
      return all.flatMap(({ deviceId, scopes }) =>
        Object.entries(scopes ?? {}).flatMap(([scope, { seq, sha256 }]) => (seq > 0 && sha256 !== null ? [{ scope, deviceId, seq, sha256 }] : [])));
    });
  }

  read({ scope, deviceId, from, to }: { scope: string; deviceId: string; from: number; to: number }, signal: AbortSignal): Promise<Uint8Array[]> {
    return this.call(signal, async () => {
      this.requireNames(scope, deviceId);
      if (to < from) return [];
      const runs = await this.runs(deviceId, scope, signal);
      const { envelopes, damaged } = await this.collect(deviceId, scope, runs, from, to, signal);
      if (envelopes.length > 0) return envelopes;
      if (damaged) throw new PosError('STORAGE', 'Un envoi d’un ordinateur de l’équipe est abîmé dans le dossier partagé. Les envois suivants de cet ordinateur attendent.', { reason: 'damaged', scope, deviceId, seq: from });
      if (runs.some((r) => r.from > from)) throw new PosError('NOT_FOUND', 'Ces envois ont déjà quitté le dossier de l’équipe. L’état complet doit être repris.', { reason: 'retired', scope, deviceId, seq: from });
      return [];
    });
  }

  append(scope: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void> {
    return this.call(signal, () => {
      this.requireNames(scope);
      if (envelopes.length === 0) return Promise.resolve();
      if (!Number.isSafeInteger(from) || from < 1 || from + envelopes.length > 9_999_999_999) throw new PosError('VALIDATION', 'Numéro d’envoi invalide.');
      if (envelopes.some((e) => e.length === 0 || e.length > FOLDER_LIMITS.envelopeBytes)) throw new PosError('VALIDATION', 'Un envoi à l’équipe est vide ou trop gros.', { reason: 'tooBig' });
      return this.alone(() => this.appendOwn(scope, from, envelopes, signal));
    });
  }

  putBlob({ scope, name }: TeamBlobRef, bytes: Uint8Array, signal: AbortSignal): Promise<void> {
    return this.call(signal, async () => {
      this.requireNames(scope, undefined, name);
      await this.alone(() => this.placeBlob(scope, name, bytes, signal));
    });
  }

  getBlob({ scope, name }: TeamBlobRef, signal: AbortSignal): Promise<Uint8Array | null> {
    return this.call(signal, async () => {
      this.requireNames(scope, undefined, name);
      for (const deviceId of await this.ask('whoHolds', { ...this.place, scope, name }, signal)) {
        const bytes = await this.blobOf(deviceId, scope, name, signal);
        if (bytes !== null) return bytes;
      }
      return null;
    });
  }

  /** Regarde les fiches toutes les dix secondes, et prévient quand celle d'un autre ordinateur change ou que le dossier répond de nouveau. */
  watch(onNews: () => void): () => void {
    let stopped = false;
    let timer: NodeJS.Timeout | undefined;
    let before: string | null = null;
    const look = async (): Promise<void> => {
      let now: string | null = null;
      try {
        await this.refresh(undefined);
        now = JSON.stringify([...this.heads_].filter(([id]) => id !== this.o.deviceId).map(([id, { stamp }]) => [id, stamp]).sort());
      } catch {
        /* injoignable : le prochain passage réussi préviendra */
      }
      if (stopped) return;
      const news = now !== null && now !== before;
      before = now;
      plan();
      if (news) onNews();
    };
    const plan = (): void => {
      timer = setTimeout(() => void look(), TEAM_WATCH.everyMs);
      timer.unref();
    };
    inBackground(plan);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }

  /* ------------------------------------------------------------------ Instantanés et ménage */

  acknowledge(received: Received, signal: AbortSignal): Promise<void> {
    return this.call(signal, () =>
      this.alone(async () => {
        this.receipts += 1;
        const text = receivedText(this.o.teamId, this.o.deviceId, received, this.receipts);
        if (Buffer.byteLength(text) > FOLDER_LIMITS.receivedBytes || parseReceived(text, this.o.teamId, this.o.deviceId) === null) throw new PosError('VALIDATION', 'Liste des envois reçus invalide ou trop longue.');
        await this.writeSheet(text, true, signal);
      }));
  }
  private receipts = Math.floor(Math.random() * 61);

  overview(signal: AbortSignal): Promise<DeviceSigns[]> {
    return this.call(signal, async () => {
      await this.refresh(signal);
      const signs = new Map([...this.heads_].map(([deviceId, { head }]): [string, DeviceSigns] => [deviceId, { deviceId, lastSign: null, scopes: head?.scopes ?? {}, received: {} }]));
      for (const sheet of await this.ask('readTeamSheets', { ...this.place, known: {}, received: true }, signal)) {
        const received = parseReceived(sheet.text ?? '', this.o.teamId, sheet.deviceId);
        if (received === null) continue;
        signs.set(sheet.deviceId, { deviceId: sheet.deviceId, scopes: signs.get(sheet.deviceId)?.scopes ?? {}, lastSign: sheet.at, received });
      }
      return [...signs.values()];
    });
  }

  putSnapshot(scope: string, seen: TeamSeen, bytes: Uint8Array, signal: AbortSignal): Promise<SnapshotInfo> {
    return this.call(signal, () => {
      this.requireNames(scope);
      return this.alone(async () => {
        const head = await this.settleOwn(signal, false);
        const sha256 = digest(bytes);
        const info: SnapshotInfo = { name: `${SNAPSHOT}${head.n + 1}-${sha256.slice(0, 16)}`, size: bytes.length, sha256, seen };
        await this.placeBlob(scope, info.name, bytes, signal);
        const now = head.scopes[scope] ?? emptyScope();
        const snapshots = [...now.snapshots.filter((s) => s.name !== info.name), info].slice(-FOLDER_LIMITS.snapshots);
        await this.writeHead({ ...head.scopes, [scope]: { ...now, snapshots } }, signal);
        // La fiche d'abord : un instantané annoncé est toujours là. Ce qui n'est plus annoncé part, restes d'un arrêt compris.
        const at = this.own(scope, BLOBS_DIR);
        const [names] = await this.ask('listTeamDirs', { ...this.place, dirs: [at] }, signal);
        const old = names!.filter((n) => n.startsWith(blobFile(SNAPSHOT)) && !snapshots.some((s) => blobFile(s.name) === n));
        await this.drop(at, old, signal);
        return info;
      });
    });
  }

  getSnapshot(deviceId: string, scope: string, name: string, signal: AbortSignal): Promise<Uint8Array | null> {
    return this.call(signal, () => {
      this.requireNames(scope, deviceId, name);
      return this.blobOf(deviceId, scope, name, signal);
    });
  }

  retire(scope: string, upTo: number, signal: AbortSignal): Promise<number> {
    return this.call(signal, () => {
      this.requireNames(scope);
      return this.alone(async () => {
        const head = await this.settleOwn(signal, false);
        const runs = await this.runs(this.o.deviceId, scope, signal);
        const last = lastStretch(runs)?.last ?? 0;
        const leaving = runs.filter((r) => r.to <= upTo && r.to < last);
        const first = lastStretch(runs.filter((r) => !leaving.includes(r)))?.first ?? 0;
        if (leaving.length === 0) return first;
        // La fiche d'abord : personne ne vient plus chercher ce qui part.
        await this.writeHead({ ...head.scopes, [scope]: { ...(head.scopes[scope] ?? emptyScope()), first } }, signal);
        await this.drop(this.own(scope), leaving.map((r) => r.name), signal);
        return first;
      });
    });
  }

  dropBlob({ scope, name }: TeamBlobRef, signal: AbortSignal): Promise<boolean> {
    return this.call(signal, async () => {
      this.requireNames(scope, undefined, name);
      return this.alone(async () => (await this.drop(this.own(scope, BLOBS_DIR), [blobFile(name)], signal)) === 1);
    });
  }

  /* ------------------------------------------------------------------ Dossier de cet ordinateur */

  private async appendOwn(scope: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void> {
    const head = await this.settleOwn(signal, false);
    const runs = await this.runs(this.o.deviceId, scope, signal);
    const { first, last } = lastStretch(runs) ?? { first: 1, last: 0 };
    if (from > last + 1) throw conflict('Le dossier de l’équipe n’a pas tous les envois précédents de cet ordinateur.', { reason: 'gap', scope, last });
    if (from < first) throw conflict('Ces envois ont déjà quitté le dossier de l’équipe.', { reason: 'retired', scope, first, last });
    let same = 0;
    // Déjà déposés : chacun doit être le même. Un fichier abîmé ne dit rien, il est redéposé.
    while (from + same <= last && same < envelopes.length) {
      const { envelopes: there } = await this.collect(this.o.deviceId, scope, runs, from + same, Math.min(last, from + envelopes.length - 1), signal);
      if (there.length === 0) break;
      there.forEach((bytes, i) => {
        if (digest(bytes) !== digest(envelopes[same + i]!)) throw this.taken(scope, from + same + i);
      });
      same += there.length;
    }
    for (const run of cut(from + same, envelopes.slice(same))) await this.placeRun(scope, run, signal);
    const end = from + envelopes.length - 1;
    const now = head.scopes[scope] ?? emptyScope();
    if (end < last && now.seq === last) return;
    const sha256 = end >= last ? digest(envelopes.at(-1)!) : await this.lastDigest(scope, runs, last, signal);
    if (now.seq === Math.max(end, last) && now.sha256 === sha256) return;
    await this.writeHead({ ...head.scopes, [scope]: { ...now, first: lastStretch(runs)?.first ?? from, seq: Math.max(end, last), sha256 } }, signal);
  }

  private taken(scope: string, seq: number): PosError {
    return conflict('Un autre envoi porte déjà ce numéro : cet Espace de travail a été restauré ou copié.', { reason: 'taken', scope, seq });
  }

  private async placeRun(scope: string, run: { from: number; to: number; envelopes: Uint8Array[] }, signal: AbortSignal): Promise<void> {
    const name = runName(run.from, run.to);
    const parts = packContainer({ teamId: this.o.teamId, deviceId: this.o.deviceId, scope, name }, run.envelopes);
    if ((await this.placeFile(this.own(scope), name, parts, false, signal)) !== 'taken') return;
    // Ce nom a déjà un autre contenu : un envoi arrivé après coup, ou un fichier abîmé, le seul qui se remplace.
    const { envelopes } = await this.collect(this.o.deviceId, scope, [{ name, from: run.from, to: run.to }], run.from, run.to, signal);
    if (envelopes.some((e, i) => digest(e) !== digest(run.envelopes[i]!))) throw this.taken(scope, run.from);
    if (envelopes.length < run.envelopes.length) await this.placeFile(this.own(scope), name, parts, true, signal);
  }

  private async placeBlob(scope: string, name: string, bytes: Uint8Array, signal: AbortSignal): Promise<void> {
    if (bytes.length > FOLDER_LIMITS.blobBytes) throw new PosError('VALIDATION', 'Ce contenu est trop gros pour être échangé avec l’équipe.', { reason: 'tooBig' });
    const file = blobFile(name);
    await this.placeFile(this.own(scope, BLOBS_DIR), file, packContainer({ teamId: this.o.teamId, deviceId: this.o.deviceId, scope, name: file }, [bytes]), true, signal);
  }

  private async placeFile(at: { deviceId: string; sub: string[] }, name: string, parts: readonly Uint8Array[], replace: boolean, signal: AbortSignal): Promise<'written' | 'same' | 'taken'> {
    this.o.requireOwned();
    return withPassage(this.o.workspace, async (source) => {
      const output = await open(source, 'wx', 0o600);
      try {
        for (const part of parts) await output.writeFile(part);
      } finally {
        await output.close();
      }
      this.o.requireOwned();
      return this.ask('placeTeamFile', { ...this.place, ...at, source, name, replace }, signal);
    });
  }

  /**
   * Fiche de cet ordinateur, refaite d'après ses fichiers si elle manque ou s'ils disent autre chose : un arrêt entre un dépôt et sa fiche, un
   * dossier restauré. `publish` : écrite aussitôt si elle a changé.
   */
  private async settleOwn(signal: AbortSignal, publish: boolean): Promise<Head> {
    const { deviceId } = this.o;
    const before = this.heads_.get(deviceId)?.head ?? null;
    if (this.mine !== null && !publish) return this.mine;
    if (this.mine === null && !this.heads_.has(deviceId)) await this.refresh(signal);
    const read = this.heads_.get(deviceId)?.head ?? before;
    const [scopes] = await this.ask('listTeamDirs', { ...this.place, dirs: [{ deviceId, sub: [] }] }, signal);
    const known = scopes!.filter(isScope).slice(0, FOLDER_LIMITS.scopes);
    const dirs = known.length === 0 ? [] : await this.ask('listTeamDirs', { ...this.place, dirs: known.map((scope) => ({ deviceId, sub: [scope] })) }, signal);
    const found: Record<string, HeadScope> = {};
    for (const [i, scope] of known.entries()) {
      const runs = runsOf(dirs[i]!);
      const { first, last } = lastStretch(runs) ?? { first: 0, last: 0 };
      const said = this.mine?.scopes[scope] ?? read?.scopes[scope] ?? emptyScope();
      found[scope] = { first, seq: last, sha256: last === 0 ? null : said.seq === last && said.sha256 !== null ? said.sha256 : await this.lastDigest(scope, runs, last, signal), snapshots: said.snapshots };
    }
    this.tried = Math.max(this.tried, read?.n ?? 0);
    const settled: Head = { format: 'project-os/team-head', version: 1, teamId: this.o.teamId, deviceId, n: Math.max(this.tried, 1), scopes: found };
    this.mine = settled;
    const same = read !== null && read.n === settled.n && sameScopes(read.scopes, found);
    if (publish && !same && known.length > 0) await this.writeHead(found, signal);
    return this.mine;
  }

  private async lastDigest(scope: string, runs: readonly Run[], last: number, signal: AbortSignal): Promise<string | null> {
    const { envelopes } = await this.collect(this.o.deviceId, scope, runs, last, last, signal);
    return envelopes[0] === undefined ? null : digest(envelopes[0]);
  }

  private async writeHead(scopes: Record<string, HeadScope>, signal: AbortSignal): Promise<void> {
    this.tried += 1;
    const head = { teamId: this.o.teamId, deviceId: this.o.deviceId, n: this.tried, scopes };
    const text = headText(head);
    if (Buffer.byteLength(text) > FOLDER_LIMITS.headBytes) throw new PosError('VALIDATION', 'Trop de projets partagés pour ce dossier d’équipe.', { reason: 'tooBig' });
    // Sans réponse, on ne sait pas ce qui est écrit : la fiche se refait d'après les fichiers.
    this.mine = null;
    await this.writeSheet(text, false, signal);
    this.mine = { format: 'project-os/team-head', version: 1, ...head };
  }

  private async writeSheet(text: string, received: boolean, signal: AbortSignal): Promise<void> {
    this.o.requireOwned();
    await this.ask('writeTeamSheet', { ...this.place, deviceId: this.o.deviceId, text, received }, signal);
  }

  private async drop(at: { deviceId: string; sub: string[] }, names: string[], signal: AbortSignal): Promise<number> {
    if (names.length === 0) return 0;
    this.o.requireOwned();
    return this.ask('dropTeamFiles', { ...this.place, ...at, names }, signal);
  }

  /* ------------------------------------------------------------------ Lecture */

  private async refresh(signal: AbortSignal | undefined): Promise<void> {
    const known = Object.fromEntries([...this.heads_].map(([id, { stamp }]) => [id, stamp]));
    const sheets = await this.ask('readTeamSheets', { ...this.place, known, received: false }, signal);
    const present = new Set(sheets.map((s) => s.deviceId));
    for (const deviceId of [...this.heads_.keys()]) if (!present.has(deviceId)) this.heads_.delete(deviceId);
    for (const { deviceId, stamp, at, text } of sheets) {
      if (text === null || stamp === null) continue;
      const head = parseHead(text, this.o.teamId, deviceId);
      // Fiche abîmée : la dernière bonne reste, elle sera relue au passage suivant.
      if (head !== null || !this.heads_.has(deviceId)) this.heads_.set(deviceId, { stamp: head === null ? '' : stamp, at, head });
    }
  }

  private async runs(deviceId: string, scope: string, signal: AbortSignal): Promise<Run[]> {
    const [names] = await this.ask('listTeamDirs', { ...this.place, dirs: [{ deviceId, sub: [scope] }] }, signal);
    return runsOf(names!);
  }

  /** Lots de `from` à `to`, jusqu'au premier qui manque ou qui est abîmé, `readBytes` au plus. */
  private async collect(deviceId: string, scope: string, runs: readonly Run[], from: number, to: number, signal: AbortSignal): Promise<{ envelopes: Uint8Array[]; damaged: boolean }> {
    const envelopes: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const need = from + envelopes.length;
      if (need > to || size >= FOLDER_LIMITS.readBytes) return { envelopes, damaged: false };
      const candidates = runs.filter((r) => r.from <= need && r.to >= need).sort((a, b) => b.to - a.to);
      const before = envelopes.length;
      let damaged = false;
      for (const run of candidates) {
        const parts = await this.fetch(deviceId, [scope], run.name, scope, FOLDER_LIMITS.runBytes + FOLDER_LIMITS.envelopeBytes, signal);
        if (parts === 'absent') continue;
        for (const part of parts?.slice(need - run.from, to - run.from + 1) ?? []) {
          if (part === null || (size > 0 && size + part.length > FOLDER_LIMITS.readBytes)) break;
          envelopes.push(part);
          size += part.length;
        }
        if (envelopes.length > before) break;
        damaged = true;
      }
      if (envelopes.length === before) return { envelopes, damaged };
    }
  }

  private async blobOf(deviceId: string, scope: string, name: string, signal: AbortSignal): Promise<Uint8Array | null> {
    const parts = await this.fetch(deviceId, [scope, BLOBS_DIR], blobFile(name), scope, FOLDER_LIMITS.blobBytes, signal);
    return parts === 'absent' ? null : (parts?.[0] ?? null);
  }

  /** Apporte un contenant sur ce poste et l'ouvre ; `null` : abîmé. */
  private fetch(deviceId: string, sub: string[], name: string, scope: string, maxBytes: number, signal: AbortSignal): Promise<(Uint8Array | null)[] | null | 'absent'> {
    return withPassage(this.o.workspace, async (target) => {
      try {
        const from = { root: join(this.o.folder, TEAM_DIR), name: [deviceId, ...sub, name].join('/') };
        const brought = await this.ask('bring', { from, target, reread: false, maxBytes: maxBytes + FOLDER_LIMITS.containerHeaderBytes }, signal);
        if (brought === null) return 'absent';
      } catch (e) {
        // Lien, dossier ou fichier trop gros à cette place.
        if (isUnfit(e)) return null;
        throw e;
      }
      return openContainer({ teamId: this.o.teamId, deviceId, scope, name }, await readFile(target));
    });
  }

  /* ------------------------------------------------------------------ Outils */

  private get place(): { folder: string; teamId: string } {
    return { folder: this.o.folder, teamId: this.o.teamId };
  }

  private own(...sub: string[]): { deviceId: string; sub: string[] } {
    return { deviceId: this.o.deviceId, sub };
  }

  private requireNames(scope: string, deviceId?: string, blob?: string): void {
    if (!isScope(scope) || (deviceId !== undefined && !isDeviceId(deviceId)) || (blob !== undefined && !isBlobName(blob))) throw new PosError('VALIDATION', 'Portée, ordinateur ou contenu invalide.');
  }

  private async ask<N extends GestureName>(name: N, args: GestureArgs<N>, signal: AbortSignal | undefined): Promise<GestureResult<N>> {
    // Un gros envoi avance morceau par morceau ; le reste est bref.
    const silenceMs = name === 'placeTeamFile' || name === 'bring' ? SHARED_FOLDER_RULES.chunkMs : SHARED_FOLDER_RULES.gestureMs;
    try {
      return await this.shared.ask(locationOf(this.o.real), this.o.folder, name, args, { signal, silenceMs });
    } catch (e) {
      throw explained(e, name, this.o.workspace);
    }
  }

  /** Une écriture à la fois dans le dossier de cet ordinateur. */
  private alone<T>(work: () => Promise<T>): Promise<T> {
    const run = this.last.then(work, work);
    this.last = run.catch(() => undefined);
    return run;
  }

  /** Un geste du transport, hors de la file des opérations de l'écran . Abandonné, il rend la raison de l'abandon. */
  private call<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    return awayFromQueue(async () => {
      signal.throwIfAborted();
      try {
        return await work();
      } catch (e) {
        signal.throwIfAborted();
        throw e;
      }
    });
  }
}

const SNAPSHOT = 'instantane-';
const WRITES: ReadonlySet<GestureName> = new Set(['placeTeamFile', 'writeTeamSheet', 'dropTeamFiles']);

/** Une erreur du disque dite avec sa raison : le dossier de l'équipe, ou le disque de cet ordinateur. */
function explained(e: unknown, name: GestureName, workspace: string): unknown {
  if (PosError.is(e)) return e;
  const { code, path } = e as NodeJS.ErrnoException;
  // Lire le dossier ne remplit pas un disque : c'est celui du poste.
  if (path?.startsWith(workspace) || (name === 'bring' && ['ENOSPC', 'EDQUOT'].includes(code ?? ''))) {
    return new PosError('STORAGE', 'Le disque de cet ordinateur n’a pas pu être écrit ou lu : les échanges de l’équipe attendent. Vérifiez la place libre.', { reason: 'localDisk', code });
  }
  const cause = teamFolderCause(e, WRITES.has(name));
  return cause === null ? e : teamFolderRefusal(cause);
}

const sameScopes = (a: Record<string, HeadScope>, b: Record<string, HeadScope>): boolean => {
  const text = (s: Record<string, HeadScope>) => JSON.stringify(Object.keys(s).sort().map((k) => [k, s[k]]));
  return text(a) === text(b);
};
