/**
 * Lots et contenus d'une équipe sur le disque du serveur (D-541). Même disposition que le dossier partagé (`transport/folder/layout.ts`) : passer de
 * l'un à l'autre, ou sauvegarder, c'est copier des fichiers. Ici, le serveur écrit pour chacun, dans le sous-dossier de son ordinateur.
 *
 * L'état tient en mémoire et se relit des fichiers au démarrage : aucun index à réparer après un arrêt brutal. Un fichier de lots ne change
 * jamais ; les petits sont regroupés, puis retirés une fois le grand posé.
 */
import { createHash } from 'node:crypto';
import { mkdir, open, readdir, readFile, rm, stat, statfs, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BLOB_DIRS, blobFile, blobNameOf, cut, digest, FOLDER_LIMITS, headText, isDeviceId, isScope, markerText, openContainer, packContainer, parseHead, parseMarker, parseReceived, payloadSize,
  HEAD_FILE, RECEIVED_FILE, receivedText, runName, runsOf, sealDigest, stretchFrom, stretchOf, TEAM_DIR, TEAM_MARKER, type Received, type Run,
} from '../backend/modules/team/transport/folder/layout';
import { TEAM_BLOB_KINDS, type TeamBlobRef, type TeamHead, type TeamSign } from '../core/contracts/team';
import { TEAM_SERVER_LIMITS } from '../core/contracts/team-server';
import { placeBytes, placeFile, TEMPORARY, Turns } from './disk';
import { Refusal } from './refusal';

export const STORE_RULES = {
  /** Petits fichiers de lots d'une suite avant de les regrouper. */
  smallRuns: 64,
  /** Place toujours laissée sur le disque : de quoi démarrer, regrouper et sauvegarder. */
  freeBytes: 256 * 1024 * 1024,
  /** Sur un disque plein, un administrateur peut encore écarter quelqu'un : ses lots d'équipe vont jusqu'ici. */
  lastBytes: 64 * 1024 * 1024,
  /** Petits fichiers : le disque a aussi un nombre d'entrées. Les mêmes deux réserves. */
  freeFiles: 10_000,
  lastFiles: 1_000,
  /** Lots d'équipe qu'une personne peut toujours déposer, même au-delà de sa part. */
  teamBytes: 64 * 1024 * 1024,
  /** Un fichier occupe au moins cela sur le disque. */
  blockBytes: 4096,
  /** Mesure du disque ; les essais jouent le leur. */
  disk: (dir: string): Promise<{ bavail: number; bsize: number; files: number; ffree: number }> => statfs(dir),
};
const SMALL_LOTS = FOLDER_LIMITS.runLots / 2;

interface Stream {
  runs: Run[];
  first: number;
  last: number;
  sha256: string | null;
  /** Numéro de son dernier changement visible des autres (`mark`). */
  at?: number;
}
interface Blob {
  size: number;
  /** Date du dépôt. */
  at: number;
}
/** Pour qui l'on dépose. */
export interface Depositor {
  /** Ordinateurs de cette personne, comptés ensemble : elle ne prend pas plus de la moitié de la place. `null` : sans compter (administrateur). */
  devices: readonly string[] | null;
  /** Tous ceux qu'elle a eus, écartés compris : en changer ne lui rend pas toute sa part. */
  ever?: readonly string[];
  /** Lots sans lesquels personne ne peut plus être écarté : ils passent avec la dernière réserve. */
  isVital?: boolean;
  isTeam?: boolean;
}
/** Signe de vie d'un ordinateur ; ce qu'il a reçu reste dans `recu.json`. */
type Sign = Pick<TeamSign, 'deviceId' | 'at'>;
const ANYONE: Depositor = { devices: null };
interface Usage {
  runs: Map<string, number>;
  blobs: Map<string, number>;
  /** Portées qui ont un dossier ici, même vidé depuis. */
  scopes: Set<string>;
  bytes: number;
  /** Dont lots d'équipe. */
  teamBytes: number;
}
/** Fichiers et dossiers : une portée a le sien, et d'ordinaire un de plus par sorte de contenu. */
const entries = (u: Usage | undefined): number => (u === undefined ? 0 : u.runs.size + u.blobs.size + 2 * u.scopes.size);
export interface AppendOptions {
  by?: Depositor;
  /** Une suite neuve peut commencer plus loin que 1 : reprise d'une autre place, dont les premiers lots ont été retirés. */
  anywhere?: boolean;
  /** Appelé juste avant chaque écriture ; il lève pour l'empêcher. */
  check?: () => void;
}
const free = (): void => undefined;
export interface OpenedBlob {
  size: number;
  sha256: string;
  file: FileHandle;
  /** Où commence le contenu dans le fichier. */
  at: number;
}

const isMissing = (e: unknown): boolean => (e as NodeJS.ErrnoException).code === 'ENOENT';
const listDir = (dir: string): Promise<string[]> => readdir(dir).catch((e: unknown) => (isMissing(e) ? [] : Promise.reject(e as Error)));
const blobKey = ({ scope, kind, name }: TeamBlobRef): string => `${scope} ${kind} ${name}`;

export class TeamStore {
  private readonly base: string;
  private readonly streams = new Map<string, Map<string, Stream>>();
  private readonly blobs = new Map<string, Map<string, Blob>>();
  private readonly signs_ = new Map<string, Sign>();
  /** Taille de ce que chacun dit avoir reçu. */
  private readonly signBytes = new Map<string, number>();
  private readonly turns = new Turns();
  private readonly listeners = new Set<(deviceId: string) => void>();
  /** Place prise par chaque ordinateur, et place promise aux dépôts en route. */
  private readonly usage = new Map<string, Usage>();
  private readonly held = new Set<{ deviceId: string; bytes: number }>();
  private readonly admissions = new Turns();
  private receipts = 0;
  /** Avance à chaque lot déposé ou retiré. Une liste se fait une fois pour tous ceux qui la demandent, pas une fois chacun. */
  private mark_ = 0;
  private readonly told = new Map<number, Buffer>();
  private team: string | null = null;

  private constructor(dir: string, private readonly readOnly: boolean) {
    this.base = join(dir, TEAM_DIR);
  }

  /** `readOnly` : pour copier pendant qu'un serveur tourne ; rien n'est créé ni rangé. */
  static async open(dir: string, { readOnly = false } = {}): Promise<TeamStore> {
    const store = new TeamStore(dir, readOnly);
    if (!readOnly) await mkdir(store.base, { recursive: true, mode: 0o700 });
    await store.load();
    return store;
  }

  get teamId(): string | null {
    return this.team;
  }
  /** Personne n'a encore rien déposé : une ouverture restée sans suite peut être remplacée. */
  get isEmpty(): boolean {
    return this.streams.size === 0;
  }
  async setTeam(teamId: string): Promise<void> {
    if (this.team === teamId) return;
    if (!this.isEmpty) throw new Refusal('otherTeam');
    for (const name of await readdir(this.base)) await rm(join(this.base, name), { recursive: true, force: true });
    this.blobs.clear();
    this.signs_.clear();
    this.signBytes.clear();
    this.usage.clear();
    await placeBytes(this.base, TEAM_MARKER, [markerText(teamId)]);
    this.team = teamId;
  }

  /** Prévient après chaque changement, avec l'ordinateur qui l'a fait. */
  onChange(listener: (deviceId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed(deviceId: string): void {
    for (const listener of [...this.listeners]) listener(deviceId);
  }

  /* ------------------------------------------------------------------ Lots */

  get mark(): number {
    return this.mark_;
  }
  /** `since` : seulement les suites changées après ce numéro. */
  heads(since = -1): TeamHead[] {
    return [...this.streams].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([deviceId, scopes]) =>
      [...scopes].flatMap(([scope, { first, last, sha256, at = 0 }]) => (at > since && last >= first && sha256 !== null ? [{ scope, deviceId, first, seq: last, sha256 }] : [])));
  }
  /** La même liste, prête à partir. */
  headsText(since = -1): Buffer {
    const known = this.told.get(since);
    if (known !== undefined) return known;
    if (this.told.size >= 8) this.told.clear();
    const text = Buffer.from(JSON.stringify(this.heads(since)));
    this.told.set(since, text);
    return text;
  }

  read(deviceId: string, scope: string, from: number, to: number, maxBytes: number = TEAM_SERVER_LIMITS.readBytes): Promise<Uint8Array[]> {
    return this.alone(deviceId, scope, async () => {
      const at = this.streams.get(deviceId)?.get(scope);
      if (at === undefined || from > at.last) return [];
      if (from < at.first) throw new Refusal('retired', at.last);
      const envelopes = await this.collect(deviceId, scope, at.runs, from, Math.min(to, at.last), maxBytes);
      if (envelopes.length === 0 && to >= from) throw new Refusal('damaged', from - 1);
      return envelopes;
    });
  }

  append(deviceId: string, scope: string, from: number, envelopes: readonly Uint8Array[], { anywhere = false, check = free, by = ANYONE }: AppendOptions = {}): Promise<void> {
    return this.alone(deviceId, scope, async () => {
      const digests = envelopes.map(sealDigest);
      if (envelopes.length === 0 || digests.includes(null)) throw new Refusal('bad');
      const at = this.streams.get(deviceId)?.get(scope) ?? { runs: [], first: anywhere && scope !== 'team' ? from : 1, last: (anywhere && scope !== 'team' ? from : 1) - 1, sha256: null };
      if (from > at.last + 1) throw new Refusal('gap', at.last);
      if (from < at.first) throw new Refusal('retired', at.last);
      let same = 0;
      while (from + same <= at.last && same < envelopes.length) {
        const there = await this.collect(deviceId, scope, at.runs, from + same, Math.min(at.last, from + envelopes.length - 1), TEAM_SERVER_LIMITS.readBytes);
        // Abîmé ici : l'exemplaire proposé le remplace.
        if (there.length === 0) break;
        there.forEach((bytes, i) => {
          if (digest(bytes) !== digest(envelopes[same + i]!)) throw new Refusal('taken', at.last);
        });
        same += there.length;
      }
      if (same === envelopes.length) return;
      const rest = envelopes.slice(same);
      this.requireScope(deviceId, scope, by);
      const runs = [...at.runs];
      await this.inRoom(deviceId, rest.reduce((n, e) => n + e.length, 0), { ...by, isTeam: scope === 'team' }, async () => {
        check();
        for (const run of cut(from + same, rest)) runs.push(await this.placeRun(deviceId, scope, run.from, run.envelopes));
      });
      const end = from + envelopes.length - 1;
      this.keep(deviceId, scope, { runs: sorted(runs), first: at.first, last: Math.max(at.last, end), sha256: end >= at.last ? digests.at(-1)! : at.sha256 });
      this.changed(deviceId);
      // Rangement seulement : son échec ne retire rien à ce qui est déposé.
      await this.gather(deviceId, scope).catch((e: unknown) => console.error('Regroupement remis à plus tard :', (e as Error).message));
    });
  }

  retire(deviceId: string, scope: string, upTo: number): Promise<void> {
    return this.alone(deviceId, scope, async () => {
      if (scope === 'team') throw new Refusal('bad');
      const at = this.streams.get(deviceId)?.get(scope);
      const leaving = at?.runs.filter((r) => r.to <= upTo && r.to < at.last) ?? [];
      if (at === undefined || leaving.length === 0) return;
      this.keep(deviceId, scope, { ...at, runs: at.runs.filter((r) => !leaving.includes(r)), first: Math.max(at.first, ...leaving.map((r) => r.to + 1)) });
      // Du plus ancien au plus récent : un arrêt au milieu ne laisse pas de trou.
      for (const { name } of leaving) await this.dropRun(deviceId, scope, name);
    });
  }

  private keep(deviceId: string, scope: string, stream: Stream): void {
    const scopes = this.streams.get(deviceId) ?? new Map<string, Stream>();
    const before = scopes.get(scope);
    // Un regroupement ne change rien pour les autres.
    const isSame = before !== undefined && before.first === stream.first && before.last === stream.last && before.sha256 === stream.sha256;
    if (!isSame) {
      this.mark_ += 1;
      this.told.clear();
    }
    scopes.set(scope, { ...stream, at: isSame ? before.at ?? 0 : this.mark_ });
    this.streams.set(deviceId, scopes);
  }

  private async placeRun(deviceId: string, scope: string, from: number, envelopes: readonly Uint8Array[]): Promise<Run> {
    const to = from + envelopes.length - 1;
    const name = runName(from, to);
    const dir = this.dir(deviceId, scope);
    this.usageOf(deviceId).scopes.add(scope);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const parts = packContainer({ teamId: this.team!, deviceId, scope, name }, envelopes);
    await placeBytes(dir, name, parts);
    this.weigh(deviceId, 'runs', `${scope}/${name}`, parts.reduce((n, p) => n + p.length, 0));
    return { name, from, to };
  }
  private async dropRun(deviceId: string, scope: string, name: string): Promise<void> {
    await rm(join(this.dir(deviceId, scope), name), { force: true });
    this.weigh(deviceId, 'runs', `${scope}/${name}`, null);
  }

  /** Lots de `from` à `to`, jusqu'au premier abîmé ; `maxBytes` au plus, un lot au moins. */
  private async collect(deviceId: string, scope: string, runs: readonly Run[], from: number, to: number, maxBytes: number): Promise<Uint8Array[]> {
    const out: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const need = from + out.length;
      if (need > to || size >= maxBytes) return out;
      const before = out.length;
      for (const run of runs.filter((r) => r.from <= need && r.to >= need).sort((a, b) => b.to - a.to)) {
        const parts = await this.openRun(deviceId, scope, run);
        for (const part of parts.slice(need - run.from, to - run.from + 1)) {
          if (part === null || (size > 0 && size + part.length > maxBytes)) break;
          out.push(part);
          size += part.length;
        }
        if (out.length > before) break;
      }
      if (out.length === before) return out;
    }
  }
  private async openRun(deviceId: string, scope: string, { name }: Run): Promise<(Uint8Array | null)[]> {
    try {
      return openContainer({ teamId: this.team!, deviceId, scope, name }, await readFile(join(this.dir(deviceId, scope), name))) ?? [];
    } catch (e) {
      if (isMissing(e)) return [];
      throw e;
    }
  }

  /** Regroupe les petits fichiers voisins. Le grand est posé avant que les petits partent ; un arrêt entre les deux laisse des doubles, sans effet. */
  private async gather(deviceId: string, scope: string): Promise<void> {
    const at = this.streams.get(deviceId)!.get(scope)!;
    const small = at.runs.filter((r) => r.to - r.from + 1 < SMALL_LOTS && r.from >= at.first);
    if (small.length < STORE_RULES.smallRuns) return;
    const [from, to] = [small[0]!.from, small.at(-1)!.to];
    const placed: Run[] = [];
    for (let next = from; next <= to; ) {
      const envelopes = (await this.collect(deviceId, scope, at.runs, next, Math.min(to, next + FOLDER_LIMITS.runLots - 1), FOLDER_LIMITS.runBytes)).slice(0, FOLDER_LIMITS.runLots);
      if (envelopes.length === 0) break;
      const run = { name: runName(next, next + envelopes.length - 1), from: next, to: next + envelopes.length - 1 };
      if (!at.runs.some((r) => r.name === run.name)) placed.push(await this.placeRun(deviceId, scope, next, envelopes));
      next = run.to + 1;
    }
    const useless = at.runs.filter((r) => placed.some((p) => p.from <= r.from && p.to >= r.to));
    this.keep(deviceId, scope, { ...at, runs: sorted([...at.runs.filter((r) => !useless.includes(r)), ...placed]) });
    for (const { name } of useless) await this.dropRun(deviceId, scope, name);
  }

  /* ------------------------------------------------------------------ Signes de vie */

  signs(): Sign[] {
    return [...this.signs_.values()];
  }
  /** `person` : ses ordinateurs, dont les réponses se comptent ensemble. */
  acknowledge(deviceId: string, received: Received, check = free, person: readonly string[] = [deviceId]): Promise<void> {
    return this.alone(deviceId, '', async () => {
      this.receipts += 1;
      const text = receivedText(this.team!, deviceId, received, this.receipts);
      const bytes = Buffer.byteLength(text);
      if (bytes > FOLDER_LIMITS.receivedBytes || parseReceived(text, this.team!, deviceId) === null) throw new Refusal('bad');
      const isFirst = !this.signs_.has(deviceId);
      await this.inRoom(deviceId, bytes, ANYONE, async () => {
        check();
        // Compté et retenu d'un trait, avant d'écrire : des envois simultanés ne se partagent pas la même place.
        const others = this.countOf(person.filter((id) => id !== deviceId), (id) => this.signBytes.get(id));
        if (others + bytes > TEAM_SERVER_LIMITS.personReceived) throw new Refusal('full');
        this.signBytes.set(deviceId, bytes);
        const dir = join(this.base, deviceId);
        await mkdir(dir, { recursive: true, mode: 0o700 });
        await placeBytes(dir, RECEIVED_FILE, [text]);
        this.signs_.set(deviceId, { deviceId, at: new Date().toISOString() });
      });
      // Le premier signe apprend à qui l'a invité que sa réponse est arrivée. Les suivants n'apportent rien à prendre : ils ne réveillent personne.
      if (isFirst) this.changed(deviceId);
    });
  }
  /** Ce qu'a reçu un ordinateur qui n'est plus admis ne sert à personne. */
  async forgetSigns(isIn: (deviceId: string) => boolean): Promise<void> {
    for (const deviceId of [...this.signs_.keys()].filter((id) => !isIn(id))) {
      await this.alone(deviceId, '', async () => {
        if (isIn(deviceId)) return;
        await rm(join(this.base, deviceId, RECEIVED_FILE), { force: true });
        this.signs_.delete(deviceId);
        this.signBytes.delete(deviceId);
      });
    }
  }

  /* ------------------------------------------------------------------ Contenus */

  /** Exemplaires d'un contenu, un par ordinateur qui l'a déposé. */
  copiesOf(ref: TeamBlobRef): string[] {
    return [...(this.blobs.get(blobKey(ref))?.keys() ?? [])];
  }
  /** Tous les exemplaires d'une sorte, avec leur date. */
  copies(scope: string, kind: TeamBlobRef['kind']): { deviceId: string; name: string; at: number }[] {
    return [...this.blobs].flatMap(([key, copies]) => (key.startsWith(`${scope} ${kind} `) ? [...copies].map(([deviceId, { at }]) => ({ deviceId, name: key.split(' ')[2]!, at })) : []));
  }
  listBlobs(scope: string, kind: TeamBlobRef['kind']): { name: string; size: number }[] {
    return [...this.blobs].flatMap(([key, copies]) => {
      const [at, of, name] = key.split(' ') as [string, string, string];
      const first = copies.values().next().value;
      return at === scope && of === kind && first !== undefined ? [{ name, size: first.size }] : [];
    }).sort((a, b) => (a.name < b.name ? -1 : 1));
  }

  /** `chunks` : contenu en route, `size` octets d'empreinte `sha256`. Rien n'est posé s'il en arrive d'autres. */
  putBlob(deviceId: string, ref: TeamBlobRef, { size, sha256 }: { size: number; sha256: string }, chunks: AsyncIterable<Uint8Array>, check = free, by = ANYONE): Promise<void> {
    const { dir, file } = this.blobAt(deviceId, ref);
    return this.alone(deviceId, blobKey(ref), () => this.inRoom(deviceId, size, by, async () => {
      if (by.devices !== null && !this.blobs.get(blobKey(ref))?.has(deviceId) && this.countOf(by.devices, (d) => this.usage.get(d)?.blobs.size) >= TEAM_SERVER_LIMITS.blobs) throw new Refusal('full');
      if (by.ever && !this.blobs.get(blobKey(ref))?.has(deviceId) && this.countOf(by.ever, (d) => this.usage.get(d)?.blobs.size) >= 2 * TEAM_SERVER_LIMITS.blobs) throw new Refusal('full');
      if (!this.blobs.has(blobKey(ref)) && this.blobs.size >= TEAM_SERVER_LIMITS.allBlobs) throw new Refusal('full');
      this.requireScope(deviceId, ref.scope, by);
      this.usageOf(deviceId).scopes.add(ref.scope);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const [head] = packContainer({ teamId: this.team!, deviceId, scope: ref.scope, name: file }, [new Uint8Array()]);
      const { parts: _none, ...of } = JSON.parse(Buffer.from(head!).toString('utf8')) as Record<string, unknown>;
      await placeFile(dir, file, async (out) => {
        await out.writeFile(`${JSON.stringify({ ...of, parts: [[size, sha256]] })}\n`);
        const hash = createHash('sha256');
        let got = 0;
        for await (const chunk of chunks) {
          got += chunk.length;
          if (got > size) throw new Refusal('bad');
          hash.update(chunk);
          await out.writeFile(chunk);
        }
        if (got !== size || hash.digest('hex') !== sha256) throw new Refusal('bad');
        check();
      });
      const copies = this.blobs.get(blobKey(ref)) ?? new Map<string, Blob>();
      copies.set(deviceId, { size, at: Date.now() });
      this.blobs.set(blobKey(ref), copies);
      this.weigh(deviceId, 'blobs', blobKey(ref), (await stat(join(dir, file))).size);
      this.changed(deviceId);
    }));
  }

  /** À refermer par l'appelant ; `null` : absent ou abîmé. */
  async openBlob(deviceId: string, ref: TeamBlobRef): Promise<OpenedBlob | null> {
    const { dir, file: name } = this.blobAt(deviceId, ref);
    let file: FileHandle;
    try {
      file = await open(join(dir, name), 'r');
    } catch (e) {
      if (isMissing(e)) return null;
      throw e;
    }
    try {
      const start = Buffer.alloc(1024);
      const { bytesRead } = await file.read(start, 0, start.length, 0);
      const end = start.subarray(0, bytesRead).indexOf(0x0a);
      const [part] = end < 0 ? [] : ((JSON.parse(start.subarray(0, end).toString('utf8')) as { parts: [number, string][] }).parts);
      if (part !== undefined && (await file.stat()).size === end + 1 + part[0]) return { size: part[0], sha256: part[1], file, at: end + 1 };
    } catch (e) {
      if (!(e instanceof SyntaxError)) {
        await file.close();
        throw e;
      }
    }
    await file.close();
    return null;
  }

  removeBlob(deviceId: string, ref: TeamBlobRef): Promise<void> {
    const { dir, file } = this.blobAt(deviceId, ref);
    return this.alone(deviceId, blobKey(ref), async () => {
      const copies = this.blobs.get(blobKey(ref));
      if (!copies?.delete(deviceId)) return;
      if (copies.size === 0) this.blobs.delete(blobKey(ref));
      await rm(join(dir, file), { force: true });
      this.weigh(deviceId, 'blobs', blobKey(ref), null);
    });
  }

  private blobAt(deviceId: string, { scope, kind, name }: TeamBlobRef): { dir: string; file: string } {
    return { dir: join(this.dir(deviceId, scope), BLOB_DIRS[kind]), file: blobFile(name) };
  }

  /* ------------------------------------------------------------------ Copie */

  /** Copie tout vers `target`, prêt à servir de dossier partagé ou à être remis ici. Les fichiers sont recopiés un à un : ceux déjà là, et entiers, restent. */
  async copyTo(target: string): Promise<{ files: number }> {
    if (this.team === null) throw new Refusal('noTeam');
    const base = join(target, TEAM_DIR);
    await mkdir(base, { recursive: true, mode: 0o700 });
    const there = parseMarker(await readFile(join(base, TEAM_MARKER), 'utf8').catch((e: unknown) => (isMissing(e) ? markerText(this.team!) : Promise.reject(e as Error))));
    if (typeof there === 'string' || there.teamId !== this.team) throw new Refusal('otherTeam');
    await placeBytes(base, TEAM_MARKER, [markerText(this.team)]);
    let files = 0;
    const copy = async (from: string, dir: string, name: string, isNeeded = false): Promise<void> => {
      const bytes = await readFile(join(from, name)).catch((e: unknown) => (isMissing(e) ? null : Promise.reject(e as Error)));
      // Regroupé ou effacé entre-temps par le serveur qui tourne : la copie se refait.
      if (bytes === null && isNeeded) throw new Refusal('busy');
      if (bytes === null) return;
      const kept = await readFile(join(dir, name)).catch(() => null);
      if (kept?.equals(bytes)) return;
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await placeBytes(dir, name, [bytes]);
      files += 1;
    };
    for (const deviceId of new Set([...this.streams.keys(), ...this.signs_.keys(), ...[...this.blobs.values()].flatMap((c) => [...c.keys()])])) {
      const scopes: Record<string, { first: number; seq: number; sha256: string | null }> = {};
      for (const scope of this.streams.get(deviceId)?.keys() ?? []) {
        // Pendant la copie d'une suite, personne ne la regroupe ni ne la raccourcit.
        await this.alone(deviceId, scope, async () => {
          const at = this.streams.get(deviceId)!.get(scope)!;
          for (const run of at.runs) await copy(this.dir(deviceId, scope), join(base, deviceId, scope), run.name, true);
          scopes[scope] = { first: at.first, seq: at.last, sha256: at.sha256 };
        });
      }
      await copy(join(this.base, deviceId), join(base, deviceId), RECEIVED_FILE);
      await mkdir(join(base, deviceId), { recursive: true, mode: 0o700 });
      await placeBytes(join(base, deviceId), HEAD_FILE, [headText({ teamId: this.team, deviceId, n: 1, scopes })]);
    }
    for (const [key, copies] of this.blobs) {
      const [scope, kind, name] = key.split(' ') as [string, TeamBlobRef['kind'], string];
      for (const deviceId of copies.keys()) {
        const { dir, file } = this.blobAt(deviceId, { scope, kind, name });
        await copy(dir, join(base, deviceId, scope, BLOB_DIRS[kind]), file);
      }
    }
    return { files };
  }

  /* ------------------------------------------------------------------ Démarrage */

  private async load(): Promise<void> {
    const text = await readFile(join(this.base, TEAM_MARKER), 'utf8').catch((e: unknown) => (isMissing(e) ? null : Promise.reject(e as Error)));
    if (text === null) return;
    const marker = parseMarker(text);
    if (typeof marker === 'string') throw new Error(marker === 'markerNewer' ? 'Ces données viennent d’une version plus récente du serveur. Mettez-le à jour.' : `La fiche ${TEAM_MARKER} est illisible. Remettez-la depuis une sauvegarde.`);
    this.team = marker.teamId;
    for (const deviceId of (await readdir(this.base)).filter(isDeviceId)) {
      const own = join(this.base, deviceId);
      const names = await this.namesIn(own);
      const head = parseHead(await readFile(join(own, HEAD_FILE), 'utf8').catch(() => ''), marker.teamId, deviceId);
      for (const scope of names.filter(isScope)) await this.loadScope(deviceId, scope, head?.scopes[scope]?.first ?? 0);
      // Fiche d'un dossier partagé ou d'une copie remise ici : vraie à l'arrivée seulement, le serveur ne la tient pas à jour.
      if (head !== null && !this.readOnly) await rm(join(own, HEAD_FILE), { force: true });
      if (names.includes(RECEIVED_FILE)) {
        const { mtime, size } = await stat(join(own, RECEIVED_FILE));
        this.signBytes.set(deviceId, size);
        this.signs_.set(deviceId, { deviceId, at: mtime.toISOString() });
      }
    }
  }
  private async loadScope(deviceId: string, scope: string, first: number): Promise<void> {
    const dir = this.dir(deviceId, scope);
    this.usageOf(deviceId).scopes.add(scope);
    let runs = runsOf(await this.namesIn(dir));
    for (const { name } of runs) this.weigh(deviceId, 'runs', `${scope}/${name}`, (await stat(join(dir, name))).size);
    let at = stretchOf(scope, runs, first);
    // Jusqu'au dernier lot qui se relit : au-delà, son auteur le redéposera.
    while (at.last >= at.first) {
      const { last } = at;
      const [envelope] = await this.collect(deviceId, scope, runs, last, last, 1);
      const sha256 = envelope === undefined ? null : sealDigest(envelope);
      if (sha256 !== null) {
        this.keep(deviceId, scope, { runs, first: at.first, last, sha256 });
        break;
      }
      const broken = runs.filter((r) => r.to >= last);
      runs = runs.filter((r) => r.to < last);
      // Un seul lot abîmé en fin de fichier ne condamne pas ceux d'avant.
      const sound = await Promise.all(broken.map(async (r) => ({ r, parts: await this.openRun(deviceId, scope, r) })));
      const rest = Math.max(0, ...sound.map(({ r, parts }) => r.from - 1 + (parts.findIndex((p) => p === null) < 0 ? 0 : parts.findIndex((p) => p === null))).filter((n) => n < last));
      if (rest > (runs.at(-1)?.to ?? 0)) runs = sorted([...runs, ...broken.map((r) => ({ ...r, to: Math.min(r.to, rest) })).filter((r) => r.to >= r.from)]);
      at = stretchFrom(runs, at.first);
    }
    for (const kind of TEAM_BLOB_KINDS) {
      for (const file of await this.namesIn(join(dir, BLOB_DIRS[kind]))) {
        const name = blobNameOf(file);
        const there = await stat(join(dir, BLOB_DIRS[kind], file));
        const size = payloadSize({ teamId: this.team!, deviceId, scope, name: file }, there.size);
        if (name === null) continue;
        const key = blobKey({ scope, kind, name });
        this.weigh(deviceId, 'blobs', key, there.size);
        if (size === null) continue;
        this.blobs.set(key, (this.blobs.get(key) ?? new Map<string, Blob>()).set(deviceId, { size, at: there.mtimeMs }));
      }
    }
  }
  /** Noms d'un dossier, sans les restes d'une écriture coupée, retirés au passage. */
  private async namesIn(dir: string): Promise<string[]> {
    const names = await listDir(dir);
    for (const name of names) if (name.startsWith(TEMPORARY) && !this.readOnly) await rm(join(dir, name), { force: true });
    return names.filter((n) => !n.startsWith(TEMPORARY));
  }

  /* ------------------------------------------------------------------ Outils */

  private dir(deviceId: string, scope: string): string {
    if (!isDeviceId(deviceId) || !isScope(scope)) throw new Refusal('bad');
    return join(this.base, deviceId, scope);
  }
  private alone<T>(deviceId: string, what: string, work: () => Promise<T>): Promise<T> {
    if (this.team === null) return Promise.reject(new Refusal('noTeam'));
    return this.turns.take(`${deviceId} ${what}`, work);
  }
  /** `bytes` nul : le fichier est parti. */
  private weigh(deviceId: string, what: 'runs' | 'blobs', file: string, bytes: number | null): void {
    const usage = this.usageOf(deviceId);
    const { blockBytes } = STORE_RULES;
    const taken = bytes === null ? 0 : Math.max(1, Math.ceil(bytes / blockBytes)) * blockBytes;
    const more = taken - (usage[what].get(file) ?? 0);
    if (bytes === null) usage[what].delete(file);
    else usage[what].set(file, taken);
    usage.bytes += more;
    if (what === 'runs' && file.startsWith('team/')) usage.teamBytes += more;
  }
  private usageOf(deviceId: string): Usage {
    const usage = this.usage.get(deviceId) ?? { runs: new Map<string, number>(), blobs: new Map<string, number>(), scopes: new Set<string>(), bytes: 0, teamBytes: 0 };
    this.usage.set(deviceId, usage);
    return usage;
  }
  private countOf(devices: Iterable<string>, of: (deviceId: string) => number | undefined): number {
    let n = 0;
    for (const id of devices) n += of(id) ?? 0;
    return n;
  }
  /** Une suite de plus. Celles de l'équipe et des administrateurs passent toujours : c'est par elles qu'on écarte quelqu'un. */
  private requireScope(deviceId: string, scope: string, { devices, ever }: Depositor): void {
    if (scope === 'team' || scope === 'admins' || this.usage.get(deviceId)?.scopes.has(scope)) return;
    const scopesOf = (id: string): number | undefined => this.usage.get(id)?.scopes.size;
    if (devices !== null && this.countOf(devices, scopesOf) >= TEAM_SERVER_LIMITS.scopes) throw new Refusal('full');
    if (ever && this.countOf(ever, scopesOf) >= 2 * TEAM_SERVER_LIMITS.scopes) throw new Refusal('full');
    if (this.countOf(this.usage.keys(), scopesOf) >= TEAM_SERVER_LIMITS.allScopes) throw new Refusal('full');
  }

  /** Réserve la place le temps du dépôt : des envois simultanés ne se partagent pas la même. */
  private async inRoom<T>(deviceId: string, bytes: number, { devices, ever, isVital = false, isTeam = false }: Depositor, work: () => Promise<T>): Promise<T> {
    const mine = { deviceId, bytes };
    await this.admissions.take('', async () => {
      // Relevé avant de regarder le disque : un dépôt qui finit pendant ce temps est compté deux fois, jamais oublié.
      const promised = [...this.held];
      const { bavail, bsize, files, ffree } = await STORE_RULES.disk(this.base);
      const left = bavail * bsize;
      const sum = (of: readonly { bytes: number }[]): number => of.reduce((n, h) => n + h.bytes, 0);
      if (isVital ? left < STORE_RULES.lastBytes + bytes : left - sum(promised) < STORE_RULES.freeBytes + bytes) throw new Refusal('full');
      // Certains systèmes ne comptent pas les entrées : ils disent zéro.
      if (files > 0 && ffree < (isVital ? STORE_RULES.lastFiles : STORE_RULES.freeFiles)) throw new Refusal('full');
      const isSpared = isTeam && devices !== null && this.countOf(devices, (id) => this.usage.get(id)?.teamBytes) + bytes <= STORE_RULES.teamBytes
        && this.countOf(ever ?? [], (id) => this.usage.get(id)?.teamBytes) + bytes <= 2 * STORE_RULES.teamBytes;
      if (devices !== null && !isSpared) {
        const bytesOf = (id: string): number | undefined => this.usage.get(id)?.bytes;
        const taken = this.countOf(devices, bytesOf) + sum(promised.filter((h) => devices.includes(h.deviceId)));
        const whole = this.countOf(this.usage.keys(), bytesOf) + left - STORE_RULES.freeBytes;
        if (taken + bytes > whole / 2) throw new Refusal('full');
        if (ever && this.countOf(ever, bytesOf) + sum(promised.filter((h) => ever.includes(h.deviceId))) + bytes > (whole * 3) / 4) throw new Refusal('full');
        const entriesOf = (id: string): number => entries(this.usage.get(id));
        if (files > 0 && this.countOf(devices, entriesOf) >= (this.countOf(this.usage.keys(), entriesOf) + ffree - STORE_RULES.freeFiles) / 2) throw new Refusal('full');
      }
      this.held.add(mine);
    });
    try {
      return await work();
    } finally {
      this.held.delete(mine);
    }
  }
}

/** Dans l'ordre, chaque fichier une fois : le dernier dit l'emporte. */
const sorted = (runs: readonly Run[]): Run[] => [...new Map(runs.map((r) => [r.name, r])).values()].sort((a, b) => a.from - b.from || a.to - b.to);
