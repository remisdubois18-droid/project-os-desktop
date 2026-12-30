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
import { TEAM_BLOB_KINDS, TEAM_LIMITS, TeamTransportError, type TeamBlobRef, type TeamHead, type TeamPulse, type TeamSign, type TeamTransport } from '../../../../../core/contracts/team';
import { awayFromQueue, inBackground } from '../../../../shared/call-place';
import { sharedFolders, type SharedFolders } from '../../../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../../../shared/gestures';
import { locationOf } from '../../../../shared/location';
import { SHARED_FOLDER_RULES } from '../../../../shared/rules';
import { withPassage } from '../../../../workspace/passage';
import { deviceIdOf } from '../../keys/envelope';
import { isOneDevice, teamFolderCause, TeamFolderAway } from './causes';
import {
  BLOB_DIRS, blobFile, blobNameOf, coveredRuns, cut, digest, FOLDER_LIMITS, headText, isBlobName, isDeviceId, isScope, lengthOf, openContainer, packContainer, packSmaller, parseHead, parsePulse, parseReceived,
  payloadSize, pulseText, receivedText, runName, runsOf, sealDigest, stretchOf, TEAM_DIR, toGroup, type Head, type HeadScope, type Received, type Run, type SheetKind,
} from './layout';

/** Rythme de l'écoute ; les essais le raccourcissent. */
export const TEAM_WATCH = {
  everyMs: 10_000,
  /** Au plus tard après ce délai, cet ordinateur relit ses propres fichiers : quelqu'un a pu en retirer. */
  ownMs: 5 * 60_000,
  /** Entre deux regards sur les petits fichiers à réunir. */
  groupMs: 10 * 60_000,
  /** Entre deux mesures de la taille du dossier. */
  weighMs: 6 * 3600_000,
};

export const GROUP_RULES = {
  /**
   * Une petite suite reste encore autant après la pose de la grande qui la contient. Une sauvegarde du serveur faite fichier par fichier a lu la liste des noms
   * avant de copier : sans ce délai, elle pourrait n'avoir ni les petites ni la grande.
   */
  keepMs: 48 * 3600_000,
  /** Fichiers ouverts au plus à chaque regard, toutes portées réunies : une foule de faux fichiers ne doit pas occuper le partage. */
  opened: 120,
};

/** Juge, pour un ordinateur et une portée, si ces octets sont bien son lot de ce numéro. */
export type LotCheck = (deviceId: string, scope: string) => (bytes: Uint8Array, seq: number) => boolean;

/** Suites illisibles écartées avant de s'en tenir au dernier lot connu. */
const SOUND_TRIES = 64;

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
  /** Un fichier dont les lots ne passent pas ce contrôle compte comme abîmé : un autre exemplaire est essayé. Absent : seuls les fichiers sont contrôlés. */
  isLot?: LotCheck;
  /** Ordinateurs connus de l'équipe : leurs dossiers se lisent avant tout autre. */
  devices?: () => readonly string[];
  /** Une entrée dans l'équipe est en cours : l'écoute regarde aussi les demandes et les réponses. */
  isEntering?: () => boolean;
  shared?: SharedFolders;
}

const emptyScope = (): HeadScope => ({ first: 0, seq: 0, sha256: null });
const isUnfit = (e: unknown): boolean => PosError.is(e) && e.code === 'VALIDATION';

export class FolderTransport implements TeamTransport {
  private readonly shared: SharedFolders;
  /** Dernière fiche lue de chaque ordinateur, tant qu'elle ne change pas. */
  private readonly heads_ = new Map<string, { stamp: string; at: number; head: Head | null }>();
  /** Fiche de cet ordinateur, contrôlée avec ses fichiers ; `null` : à refaire avant d'écrire. */
  private mine: Head | null = null;
  private settledAt = 0;
  /** Suites de cet ordinateur déjà vues illisibles : inutile de les rapporter à chaque dépôt. Lui seul les écrit. */
  private readonly duds = new Set<string>();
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
      if (this.mine === null || own === null || own.n !== this.mine.n || !sameScopes(own.scopes, this.mine.scopes) || Date.now() - this.settledAt >= TEAM_WATCH.ownMs) {
        try {
          await this.alone(() => this.settleOwn(signal, true));
        } catch (e) {
          // La place du dossier de cet ordinateur est prise : ceux des autres se lisent quand même, et le prochain dépôt dira pourquoi il échoue.
          if (!(e instanceof TeamFolderAway) || e.why !== 'notAFolder') throw e;
          this.mine = null;
        }
      }
      const all = [...this.heads_.entries()].map(([deviceId, { head }]) => ({ deviceId, scopes: deviceId === this.o.deviceId ? this.mine?.scopes : head?.scopes }));
      if (!this.heads_.has(this.o.deviceId) && this.mine !== null) all.push({ deviceId: this.o.deviceId, scopes: this.mine.scopes });
      return all.sort((a, b) => (a.deviceId < b.deviceId ? -1 : 1)).flatMap(({ deviceId, scopes }) =>
        Object.entries(scopes ?? {}).flatMap(([scope, { first, seq, sha256 }]) => (seq > 0 && sha256 !== null ? [{ scope, deviceId, first, seq, sha256 }] : [])));
    });
  }

  read({ scope, deviceId, from, to }: { scope: string; deviceId: string; from: number; to: number }, signal: AbortSignal): Promise<Uint8Array[]> {
    return this.call(signal, async () => {
      this.requireNames(scope, deviceId);
      if (to < from) return [];
      let runs = await this.runs(deviceId, scope, signal);
      let { envelopes, damaged } = await this.collect(deviceId, scope, runs, from, to, signal);
      const isNamed = (): boolean => runs.some((r) => r.from <= from && r.to >= from);
      if (envelopes.length === 0 && !damaged && isNamed()) {
        // Son auteur a réuni ses fichiers depuis que leurs noms ont été lus.
        runs = await this.runs(deviceId, scope, signal);
        ({ envelopes, damaged } = await this.collect(deviceId, scope, runs, from, to, signal));
        // La liste des noms est en retard sur le dossier : ce lot n'est pas parti, il se lira au passage suivant.
        if (envelopes.length === 0 && !damaged && isNamed()) return [];
      }
      if (envelopes.length > 0) return envelopes;
      if (damaged) throw new TeamTransportError('damaged', 'Un envoi d’un ordinateur de l’équipe est abîmé dans le dossier partagé. Les envois suivants de cet ordinateur attendent.', from - 1);
      if (runs.some((r) => r.from > from)) throw retired();
      return [];
    });
  }

  /**
   * Relit des lots déjà déposés, un fichier après l'autre, et rend les suites qui ne se lisent plus (D-1213). `breathe` : entre deux fichiers, avec le temps
   * pris par le dernier. Un lot qu'aucun nom n'annonce n'est pas abîmé, il manque : la boucle d'échange s'en charge.
   */
  reread({ scope, deviceId, from, to }: { scope: string; deviceId: string; from: number; to: number }, signal: AbortSignal, breathe: (ms: number) => Promise<void>): Promise<{ from: number; to: number }[]> {
    return this.call(signal, async () => {
      this.requireNames(scope, deviceId);
      const runs = await this.runs(deviceId, scope, signal);
      const spoiled: { from: number; to: number }[] = [];
      for (let at = from; at <= to; ) {
        const end = Math.min(to, Math.max(0, ...runs.filter((r) => r.from <= at && r.to >= at).map((r) => r.to)));
        const began = performance.now();
        const { envelopes, damaged } = end < at ? { envelopes: [], damaged: false } : await this.collect(deviceId, scope, runs, at, end, signal);
        if (envelopes.length === 0 && !damaged) break;
        if (envelopes.length === 0) spoiled.push({ from: at, to: end });
        at = envelopes.length === 0 ? end + 1 : at + envelopes.length;
        if (at <= to) await breathe(performance.now() - began);
        signal.throwIfAborted();
      }
      return spoiled;
    });
  }

  /** `afterErased` : ce qui manque avant `from` a été effacé pour de bon ; la suite repart de là, et qui ne l'avait pas reçu attend un instantané. */
  append(scope: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal, afterErased = false): Promise<void> {
    return this.call(signal, () => {
      this.requireNames(scope);
      if (envelopes.length === 0) return Promise.resolve();
      if (!Number.isSafeInteger(from) || from < 1 || from + envelopes.length > 9_999_999_999) throw new PosError('VALIDATION', 'Numéro d’envoi invalide.');
      if (envelopes.some((e) => e.length === 0 || e.length > FOLDER_LIMITS.envelopeBytes)) throw new PosError('VALIDATION', 'Un envoi à l’équipe est vide ou trop gros.', { reason: 'tooBig' });
      this.grouping?.abort();
      return this.alone(() => this.appendOwn(scope, from, envelopes, afterErased, signal));
    });
  }
  /** Remet des lots d'un autre ordinateur, sous son nom, à une place qui les a perdus (D-546). Chacun porte la signature de son auteur : le geste ne permet rien de neuf. */
  bring(scope: string, signKey: string, from: number, envelopes: readonly Uint8Array[], signal: AbortSignal): Promise<void> {
    return new FolderTransport({ ...this.o, deviceId: deviceIdOf(signKey) }).append(scope, from, envelopes, signal);
  }

  acknowledge(received: Received, signal: AbortSignal): Promise<void> {
    return this.call(signal, () =>
      this.alone(async () => {
        this.receipts += 1;
        const text = receivedText(this.o.teamId, this.o.deviceId, received, this.receipts);
        if (Buffer.byteLength(text) > FOLDER_LIMITS.receivedBytes || parseReceived(text, this.o.teamId, this.o.deviceId) === null) throw new PosError('VALIDATION', 'Liste des envois reçus invalide ou trop longue.');
        await this.writeSheet(text, 'received', signal);
      }));
  }
  private receipts = Math.floor(Math.random() * 61);

  /** `at` : horloge du serveur, la même pour tous. Une fiche là, mais illisible ou tenue, dit « rien reçu » : l'ordinateur retient alors tous les lots. */
  signs(signal: AbortSignal): Promise<TeamSign[]> {
    return this.call(signal, async () => {
      const { sheets } = await this.ask('readTeamSheets', { ...this.place, known: {}, prefer: this.prefer, sheet: 'received' }, signal);
      const latest = Math.max(0, ...sheets.map((s) => s.at));
      return sheets.map(({ deviceId, stamp, at, text }) => ({
        deviceId, at: new Date(stamp === null ? latest : at).toISOString(), received: parseReceived(text ?? '', this.o.teamId, deviceId) ?? {},
      }));
    });
  }

  pulse(bytes: Uint8Array | null, signal: AbortSignal): Promise<void> {
    return this.call(signal, async () => {
      if (bytes !== null && bytes.length > TEAM_LIMITS.pulseBytes) throw new PosError('VALIDATION', 'Ce signe est trop gros pour être échangé avec l’équipe.', { reason: 'tooBig' });
      this.beats += 1;
      const write = () => this.writeSheet(pulseText(this.o.teamId, this.o.deviceId, bytes, this.beats), 'pulse', signal);
      // Une file à part : un gros dépôt n'arrête pas les signes, et un signe lent n'arrête pas les dépôts. Aucun autre geste n'écrit ce fichier.
      const run = this.lastPulse.then(write, write);
      this.lastPulse = run.catch(() => undefined);
      await run;
    });
  }
  private lastPulse: Promise<unknown> = Promise.resolve();
  private beats = Math.floor(Math.random() * 61);

  pulses(signal: AbortSignal): Promise<TeamPulse[]> {
    return this.call(signal, async () => {
      const known = Object.fromEntries([...this.pulses_].map(([id, { stamp }]) => [id, stamp]));
      const { sheets } = await this.ask('readTeamSheets', { ...this.place, known, prefer: this.prefer, sheet: 'pulse' }, signal);
      const before = new Map(this.pulses_);
      this.pulses_.clear();
      for (const { deviceId, stamp, at, text } of sheets) {
        const last = before.get(deviceId);
        if (stamp !== null) this.pulses_.set(deviceId, { stamp, at, bytes: text === null ? (last?.bytes ?? null) : parsePulse(text, this.o.teamId, deviceId) });
        // Tenu à cet instant : pas un retrait. Le dernier signe lu vaut encore, et vieillit.
        else if (last !== undefined) this.pulses_.set(deviceId, last);
      }
      return [...this.pulses_].flatMap(([deviceId, { at, bytes }]) => (bytes === null ? [] : [{ deviceId, at: new Date(at).toISOString(), bytes }]));
    });
  }
  /** Dernier signe lu de chaque ordinateur : relu seulement s'il a changé. */
  private readonly pulses_ = new Map<string, { stamp: string; at: number; bytes: Uint8Array | null }>();

  /** Ce qui n'a pas empêché le dernier passage, mais que quelqu'un doit savoir. */
  notice(): TeamFolderAway | null {
    return this.crowded ? new TeamFolderAway('crowded') : null;
  }
  private crowded = false;

  /** Taille du dossier de l'équipe à la dernière mesure, en octets ; `null` : pas encore mesurée. */
  weight(): number | null {
    return this.weights_ && [...this.weights_.of.values()].reduce((sum, w) => sum + w.total, 0);
  }
  /** Le détail de cette mesure, par ordinateur, retirés compris : tout, et ce qu'y prennent les fichiers des projets. */
  weights(): { at: string; of: ReadonlyMap<string, { total: number; files: number }> } | null {
    return this.weights_;
  }
  private weights_: { at: string; of: Map<string, { total: number; files: number }> } | null = null;

  /** Un ordinateur à la fois : un envoi n'attend jamais la mesure entière. */
  async weigh(signal: AbortSignal): Promise<void> {
    await this.call(signal, async () => {
      const of = new Map<string, { total: number; files: number }>();
      for (const deviceId of [...this.heads_.keys()]) {
        const { total, within } = await this.ask('weighTeamDevice', { ...this.place, deviceId, sub: [], within: BLOB_DIRS.file }, signal);
        of.set(deviceId, { total, files: within });
      }
      this.weights_ = { at: new Date().toISOString(), of };
    });
  }

  retire(scope: string, upTo: number, signal: AbortSignal): Promise<void> {
    return this.call(signal, () => {
      this.requireNames(scope);
      if (scope === 'team') throw new PosError('VALIDATION', 'Les envois de la portée « équipe » se gardent tous.');
      return this.alone(async () => {
        const head = await this.settleOwn(signal, false);
        const runs = await this.runs(this.o.deviceId, scope, signal);
        const now = head.scopes[scope] ?? emptyScope();
        const leaving = runs.filter((r) => r.to <= upTo && r.to < now.seq);
        if (leaving.length === 0) return;
        const first = Math.max(now.first, ...leaving.map((r) => r.to + 1));
        // La fiche d'abord : personne ne vient plus chercher ce qui part.
        if (first !== now.first) await this.writeHead({ ...head.scopes, [scope]: { ...now, first } }, signal);
        await this.drop([scope], leaving.map((r) => r.name), signal);
      });
    });
  }

  putBlob(ref: TeamBlobRef, bytes: Uint8Array, signal: AbortSignal): Promise<void> {
    return this.call(signal, async () => {
      const { sub, file } = this.blobAt(ref);
      if (bytes.length > FOLDER_LIMITS.blobBytes[ref.kind]) throw new PosError('VALIDATION', 'Ce contenu est trop gros pour être échangé avec l’équipe.', { reason: 'tooBig' });
      const parts = packContainer({ teamId: this.o.teamId, deviceId: this.o.deviceId, scope: ref.scope, name: file }, [bytes]);
      await this.alone(() => this.placeFile(sub, file, parts, true, signal));
    });
  }

  /**
   * Déposé par plusieurs ordinateurs : le premier exemplaire entier que `fits` accepte. Un exemplaire tenu ou interdit ne cache pas les suivants ; il
   * n'est dit que si aucun ne convient. Un fichier trop gros n'est pas rapatrié.
   */
  getBlob(ref: TeamBlobRef, signal: AbortSignal, fits: (bytes: Uint8Array) => boolean = () => true): Promise<Uint8Array | null> {
    return this.call(signal, async () => {
      const { sub, file } = this.blobAt(ref);
      const maxBytes = FOLDER_LIMITS.blobBytes[ref.kind];
      let refused: unknown = null;
      for (const { deviceId, size } of await this.ask('findTeamFiles', { ...this.place, prefer: this.prefer, sub, name: file }, signal)) {
        if (size > maxBytes + FOLDER_LIMITS.containerHeaderBytes) continue;
        let parts: Awaited<ReturnType<FolderTransport['fetch']>>;
        try {
          parts = await this.fetch(deviceId, sub, file, ref.scope, maxBytes, signal);
        } catch (e) {
          if (!isOneDevice(e)) throw e;
          refused ??= e;
          continue;
        }
        if (parts !== 'absent' && parts?.[0] && fits(parts[0])) return parts[0];
      }
      if (refused !== null) throw refused;
      return null;
    });
  }

  listBlobs(scope: string, kind: TeamBlobRef['kind'], signal: AbortSignal): Promise<{ name: string; size: number }[]> {
    return this.call(signal, async () => {
      const { sub } = this.blobAt({ scope, kind, name: '-' });
      const found = new Map<string, { name: string; size: number }>();
      for (const file of await this.ask('findTeamFiles', { ...this.place, prefer: this.prefer, sub, name: null }, signal)) {
        const name = blobNameOf(file.name);
        const size = payloadSize({ teamId: this.o.teamId, deviceId: file.deviceId, scope, name: file.name }, file.size);
        if (name !== null && size !== null && !found.has(name)) found.set(name, { name, size });
      }
      return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
    });
  }

  /** Seulement ce que **cet** ordinateur a déposé : l'exemplaire d'un autre reste. */
  removeBlob(ref: TeamBlobRef, signal: AbortSignal): Promise<void> {
    return this.call(signal, async () => {
      const { sub, file } = this.blobAt(ref);
      if ((await this.alone(() => this.drop(sub, [file], signal))) === 0) throw new TeamFolderAway('busy');
    });
  }

  /** Regarde les fiches toutes les dix secondes, et prévient quand celle d'un autre ordinateur change, quand une entrée en cours avance, ou que le dossier répond de nouveau. */
  watch(onNews: () => void): () => void {
    let stopped = false;
    const stopping = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    let [groupedAt, weighedAt] = [-Infinity, -Infinity];
    let before: string | null = null;
    const look = async (): Promise<void> => {
      let now: string | null = null;
      try {
        await this.refresh(undefined);
        const entries = this.o.isEntering?.() ? await this.ask('findTeamFiles', { ...this.place, prefer: this.prefer, sub: ['team', BLOB_DIRS.join], name: null }, undefined) : [];
        const others = entries.filter((f) => f.deviceId !== this.o.deviceId).map((f) => [f.deviceId, f.name, f.size]);
        now = JSON.stringify([others, [...this.heads_].filter(([id]) => id !== this.o.deviceId).map(([id, { stamp }]) => [id, stamp]).sort()]);
      } catch {
        /* injoignable : le prochain passage réussi préviendra */
      }
      if (stopped) return;
      // Injoignable depuis ce coup d'œil : le passage qui suit dit la panne sans attendre son heure.
      const news = now === null ? before !== null : now !== before;
      before = now;
      plan();
      if (news) onNews();
      if (now === null || performance.now() - groupedAt < TEAM_WATCH.groupMs) return;
      groupedAt = performance.now();
      // Rien n'attend ce travail, et rien n'en dépend : un échec se reprend au regard suivant.
      await this.group(stopping.signal).catch(() => undefined);
      if (stopped || performance.now() - weighedAt < TEAM_WATCH.weighMs) return;
      weighedAt = performance.now();
      await this.weigh(stopping.signal).catch(() => undefined);
    };
    const plan = (): void => {
      timer = setTimeout(() => void look(), TEAM_WATCH.everyMs);
      timer.unref();
    };
    inBackground(plan);
    return () => {
      stopped = true;
      stopping.abort();
      clearTimeout(timer);
    };
  }

  /* ------------------------------------------------------------------ Dossier de cet ordinateur */

  private async appendOwn(scope: string, from: number, envelopes: readonly Uint8Array[], afterErased: boolean, signal: AbortSignal): Promise<void> {
    const sealed = sealDigest(envelopes.at(-1)!);
    if (sealed === null) throw new PosError('VALIDATION', 'Ce qui est déposé n’est pas un envoi à l’équipe.');
    const head = await this.settleOwn(signal, false);
    const runs = await this.runs(this.o.deviceId, scope, signal);
    const now = head.scopes[scope] ?? emptyScope();
    let { first, last } = stretchOf(scope, runs, now.first);
    if (last > now.seq) {
      // Des noms annoncent plus que ce que cet ordinateur a relu : seul un lot lisible compte.
      const there = await this.sound(scope, runs, now, signal);
      first = there.first;
      last = Math.max(there.seq, first - 1);
    }
    if (from > last + 1) {
      if (!afterErased) throw new TeamTransportError('gap', 'Le dossier de l’équipe n’a pas tous les envois précédents de cet ordinateur.', last);
      first = from;
      last = from - 1;
    }
    if (from < first) throw retired(last);
    let same = 0;
    // Déjà déposés : chacun doit être le même. Un fichier abîmé ne dit rien, il est redéposé.
    while (from + same <= last && same < envelopes.length) {
      const { envelopes: there } = await this.collect(this.o.deviceId, scope, runs, from + same, Math.min(last, from + envelopes.length - 1), signal);
      if (there.length === 0) break;
      there.forEach((bytes, i) => {
        if (digest(bytes) !== digest(envelopes[same + i]!)) throw taken(last);
      });
      same += there.length;
    }
    for (const run of cut(from + same, envelopes.slice(same))) await this.placeRun(scope, run, signal);
    const end = from + envelopes.length - 1;
    if (end < last && now.seq === last) return;
    const placed = { first, seq: end, sha256: sealed };
    const beyond = end >= last ? placed : await this.sound(scope, await this.runs(this.o.deviceId, scope, signal), placed, signal);
    const then = beyond.seq > end ? beyond : placed;
    if (now.seq === then.seq && now.sha256 === then.sha256) return;
    await this.writeHead({ ...head.scopes, [scope]: then }, signal);
  }

  /**
   * Réunit les petites suites de cet ordinateur : un fichier par envoi ferait des dizaines de milliers de fichiers par an, et une entrée très longue sur un
   * réseau. Les lots restent les mêmes, octet pour octet. Lancé par l'écoute, jamais pendant un envoi. Une petite suite ne part que `keepMs` après la pose de
   * la grande, celle-ci relue en entier avec les mêmes lots. Un arrêt à tout moment laisse au pire les deux.
   */
  group(signal: AbortSignal): Promise<void> {
    return this.call(signal, async () => {
      const { deviceId } = this.o;
      const all = Object.keys(this.mine?.scopes ?? {});
      if (all.length === 0) return;
      // Pas toujours les mêmes d'abord : quelques portées tenues useraient la part de toutes les autres.
      const first = this.groupTurn++ % all.length;
      const scopes = [...all.slice(first), ...all.slice(0, first)];
      const names = await this.ask('listTeamDirs', { ...this.place, dirs: scopes.map((scope) => ({ deviceId, sub: [scope] })) }, signal);
      // À chacun sa part : un fichier longtemps tenu ne doit pas empêcher de réunir les autres.
      const [left, dropping] = [{ opened: GROUP_RULES.opened }, { opened: GROUP_RULES.opened }];
      for (const [i, scope] of scopes.entries()) {
        const runs = runsOf(names[i]!).filter((r) => !this.damaged.has(`${scope}/${r.name}`));
        await this.passHeld(() => this.groupOnce(scope, runs, left, signal));
        await this.passHeld(() => this.dropCovered(scope, runs, dropping, signal));
      }
    });
  }
  private groupTurn = 0;
  /** Suites de cet ordinateur qui ne comptent pas : abîmées, ou autres que ce que dit la grande. */
  private readonly damaged = new Set<string>();
  /** Celles qui sont assez grosses pour rester seules ; elles contiennent toujours leurs petites. */
  private readonly heavy = new Set<string>();
  /** Pose ou retrait en cours : un envoi le fait céder, il se refera au regard suivant. */
  private grouping: AbortController | null = null;

  /** Un fichier tenu par un autre programme n'arrête que son propre groupe. */
  private async passHeld(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (e) {
      if (!isOneDevice(e)) throw e;
    }
  }

  private async groupOnce(scope: string, runs: readonly Run[], left: { opened: number }, signal: AbortSignal): Promise<void> {
    const { deviceId } = this.o;
    const next = (): Run[] | null => toGroup(runs, (r) => this.heavy.has(`${scope}/${r.name}`))?.slice(0, GROUP_RULES.opened) ?? null;
    for (let series = next(); series !== null; series = next()) {
      if (series.length > left.opened) {
        left.opened = 0;
        return;
      }
      const sizes = await this.ask('sizeTeamFiles', { ...this.place, deviceId, sub: [scope], names: series.map((r) => r.name) }, signal);
      // Partie depuis que les noms ont été lus : au regard suivant.
      if (sizes.includes(null)) return;
      const heavy = series.filter((_, i) => sizes[i]!.size > FOLDER_LIMITS.runBytes / 2);
      for (const { name } of heavy) this.heavy.add(`${scope}/${name}`);
      if (heavy.length > 0) continue;
      let total = 0;
      // Chacune fait moins de la moitié d'un fichier plein : il y en a toujours deux au moins.
      const fitting = series.filter((_, i) => (total += sizes[i]!.size) <= FOLDER_LIMITS.runBytes);
      const [from, to] = [fitting[0]!.from, fitting.at(-1)!.to];
      left.opened -= fitting.length;
      const { envelopes, damaged } = await this.collect(deviceId, scope, fitting, from, to, signal);
      // Compressées, elles disaient moins que leurs lots. Une suite tient dans `runBytes` une fois rouverte, pour qui la lit et pour le petit serveur : chacune reste seule.
      if (envelopes.reduce((n, e) => n + e.length, 0) > FOLDER_LIMITS.runBytes) {
        for (const { name } of fitting) this.heavy.add(`${scope}/${name}`);
        continue;
      }
      const missing = from + envelopes.length;
      if (missing <= to && !damaged) return;
      if (missing <= to) {
        this.damaged.add(`${scope}/${fitting.find((r) => r.to >= missing)!.name}`);
        return;
      }
      await this.yielding((aside) => this.placeRun(scope, { from, to, envelopes }, aside, packSmaller), signal);
      return;
    }
  }
  private async yielding(write: (signal: AbortSignal) => Promise<unknown>, signal: AbortSignal): Promise<void> {
    const grouping = new AbortController();
    this.grouping = grouping;
    try {
      await this.alone(() => write(AbortSignal.any([signal, grouping.signal])));
    } finally {
      this.grouping = null;
    }
  }

  private async dropCovered(scope: string, runs: readonly Run[], left: { opened: number }, signal: AbortSignal): Promise<void> {
    const { deviceId } = this.o;
    const { covered } = coveredRuns(runs);
    const larges = [...new Set(covered.map((c) => c.by))].slice(0, GROUP_RULES.opened);
    if (larges.length === 0) return;
    // Deux dates du serveur, jamais l'heure de ce poste : un serveur en retard ferait partir les petites trop tôt. Sa fiche est réécrite à chaque envoi.
    const wroteAt = this.heads_.get(deviceId)?.at ?? -Infinity;
    const dates = await this.ask('sizeTeamFiles', { ...this.place, deviceId, sub: [scope], names: larges.map((r) => r.name) }, signal);
    for (const [i, large] of larges.entries()) {
      const age = wroteAt - (dates[i]?.at ?? Infinity);
      if (!(age >= GROUP_RULES.keepMs) || left.opened <= 0) continue;
      left.opened -= 1;
      const { envelopes } = await this.collect(deviceId, scope, [large], large.from, large.to, signal);
      if (envelopes.length < lengthOf(large)) {
        // Abîmée : les petites comptent de nouveau, et une autre la remplacera.
        this.damaged.add(`${scope}/${large.name}`);
        continue;
      }
      const leaving: string[] = [];
      for (const { run } of covered.filter((c) => c.by === large).slice(0, Math.max(0, left.opened))) {
        left.opened -= 1;
        const parts = await this.fetch(deviceId, [scope], run.name, scope, FOLDER_LIMITS.runBytes + FOLDER_LIMITS.envelopeBytes, signal);
        const differs = parts !== null && parts !== 'absent' && parts.some((part, n) => part !== null && Buffer.compare(part, envelopes[run.from - large.from + n] ?? Buffer.alloc(0)) !== 0);
        if (differs) this.damaged.add(`${scope}/${run.name}`);
        else leaving.push(run.name);
      }
      if (leaving.length > 0) await this.yielding((aside) => this.drop([scope], leaving, aside, { name: large.name, ...dates[i]! }), signal);
    }
  }

  private async placeRun(scope: string, run: { from: number; to: number; envelopes: Uint8Array[] }, signal: AbortSignal, pack: typeof packContainer | typeof packSmaller = packContainer): Promise<void> {
    const name = runName(run.from, run.to);
    const parts = await pack({ teamId: this.o.teamId, deviceId: this.o.deviceId, scope, name }, run.envelopes);
    if ((await this.placeFile([scope], name, parts, false, signal)) !== 'taken') return;
    // Ce nom a déjà un autre contenu : un envoi arrivé après coup, ou un fichier abîmé, le seul qui se remplace.
    const { envelopes } = await this.collect(this.o.deviceId, scope, [{ name, from: run.from, to: run.to }], run.from, run.to, signal);
    if (envelopes.some((e, i) => digest(e) !== digest(run.envelopes[i]!))) throw taken(run.from - 1);
    if (envelopes.length < run.envelopes.length) await this.placeFile([scope], name, parts, true, signal);
  }

  private async placeFile(sub: string[], name: string, parts: readonly Uint8Array[], replace: boolean, signal: AbortSignal): Promise<'written' | 'same' | 'taken'> {
    this.o.requireOwned();
    this.duds.delete(`${sub.join('/')}/${name}`);
    this.damaged.delete(`${sub.join('/')}/${name}`);
    return withPassage(this.o.workspace, async (source) => {
      const output = await open(source, 'wx', 0o600);
      try {
        for (const part of parts) await output.writeFile(part);
      } finally {
        await output.close();
      }
      this.o.requireOwned();
      return this.ask('placeTeamFile', { ...this.place, deviceId: this.o.deviceId, sub, source, name, replace }, signal);
    });
  }

  /**
   * Fiche de cet ordinateur, refaite d'après ses fichiers si elle manque ou s'ils disent autre chose : un arrêt entre un dépôt et sa fiche, un
   * dossier restauré. Celle du serveur est alors remplacée. `again` : même si tout paraissait en ordre.
   */
  private async settleOwn(signal: AbortSignal, again: boolean): Promise<Head> {
    const { deviceId } = this.o;
    if (this.mine !== null && !again) return this.mine;
    this.duds.clear();
    if (this.mine === null && !this.heads_.has(deviceId)) await this.refresh(signal);
    const read = this.heads_.get(deviceId)?.head ?? null;
    const [scopes] = await this.ask('listTeamDirs', { ...this.place, dirs: [{ deviceId, sub: [] }] }, signal);
    // Les portées déjà annoncées d'abord : d'autres dossiers, même nombreux, ne prennent pas leur place.
    const known = [...new Set([...Object.keys(this.mine?.scopes ?? read?.scopes ?? {}), ...scopes!.filter(isScope)])].slice(0, FOLDER_LIMITS.scopes);
    const dirs = known.length === 0 ? [] : await this.ask('listTeamDirs', { ...this.place, dirs: known.map((scope) => ({ deviceId, sub: [scope] })) }, signal);
    const found: Record<string, HeadScope> = {};
    for (const [i, scope] of known.entries()) {
      const runs = runsOf(dirs[i]!);
      found[scope] = await this.sound(scope, runs, this.mine?.scopes[scope] ?? read?.scopes[scope] ?? emptyScope(), signal);
    }
    // Un numéro démesuré écrit par un autre ne doit pas empêcher de compter plus loin.
    this.tried = Math.max(this.tried, (read?.n ?? 0) % 1e12);
    const settled: Head = { format: 'project-os/team-head', version: 1, teamId: this.o.teamId, deviceId, n: Math.max(this.tried, 1), scopes: found };
    this.mine = settled;
    this.settledAt = Date.now();
    const same = read !== null && read.n === settled.n && sameScopes(read.scopes, found);
    if (!same && known.length > 0) await this.writeHead(found, signal);
    return this.mine;
  }

  /**
   * Ce qui peut être annoncé d'une portée : jusqu'au dernier lot qui se relit. L'empreinte vient du fichier, jamais d'une fiche ni d'un nom. `known` :
   * ce qui en était connu ; s'il y a trop de fichiers illisibles au-delà, son dernier lot est relu à la place.
   */
  private async sound(scope: string, all: readonly Run[], known: HeadScope, signal: AbortSignal): Promise<HeadScope> {
    let runs = all;
    for (let tries = 0; tries < SOUND_TRIES; tries++) {
      const { first, last } = stretchOf(scope, runs, known.first);
      if (last < first) return { first, seq: 0, sha256: null };
      const sha256 = await this.sealAt(scope, runs, last, signal);
      if (sha256 !== null) return { first, seq: last, sha256 };
      runs = runs.filter((r) => r.to < last);
    }
    const first = scope === 'team' ? 1 : Math.max(known.first, 1);
    const sha256 = known.seq < first ? null : await this.sealAt(scope, all, known.seq, signal);
    return sha256 === null ? { first: 1, seq: 0, sha256 } : { first, seq: known.seq, sha256 };
  }
  private async sealAt(scope: string, runs: readonly Run[], seq: number, signal: AbortSignal): Promise<string | null> {
    const { envelopes } = await this.collect(this.o.deviceId, scope, runs, seq, seq, signal);
    return envelopes[0] === undefined ? null : sealDigest(envelopes[0]);
  }

  private async writeHead(scopes: Record<string, HeadScope>, signal: AbortSignal): Promise<void> {
    this.tried += 1;
    const head = { teamId: this.o.teamId, deviceId: this.o.deviceId, n: this.tried, scopes };
    const text = headText(head);
    if (Buffer.byteLength(text) > FOLDER_LIMITS.headBytes) throw new PosError('VALIDATION', 'Trop de projets partagés pour ce dossier d’équipe.', { reason: 'tooBig' });
    // Sans réponse, on ne sait pas ce qui est écrit : la fiche se refait d'après les fichiers.
    this.mine = null;
    await this.writeSheet(text, 'head', signal);
    this.mine = { format: 'project-os/team-head', version: 1, ...head };
  }

  private async writeSheet(text: string, sheet: SheetKind, signal: AbortSignal): Promise<void> {
    this.o.requireOwned();
    await this.ask('writeTeamSheet', { ...this.place, deviceId: this.o.deviceId, text, sheet }, signal);
  }

  private async drop(sub: string[], names: string[], signal: AbortSignal, under?: { name: string; size: number; at: number }): Promise<number> {
    if (names.length === 0) return 0;
    this.o.requireOwned();
    return this.ask('dropTeamFiles', { ...this.place, deviceId: this.o.deviceId, sub, names, ...(under && { under }) }, signal);
  }

  /* ------------------------------------------------------------------ Lecture */

  private async refresh(signal: AbortSignal | undefined): Promise<void> {
    const known = Object.fromEntries([...this.heads_].map(([id, { stamp }]) => [id, stamp]));
    const { sheets, whole } = await this.ask('readTeamSheets', { ...this.place, known, prefer: this.prefer, sheet: 'head' }, signal);
    this.crowded = !whole;
    const present = new Set(sheets.map((s) => s.deviceId));
    for (const deviceId of [...this.heads_.keys()]) if (!present.has(deviceId)) this.heads_.delete(deviceId);
    for (const { deviceId, stamp, at, text } of sheets) {
      if (text === null || stamp === null) continue;
      const head = parseHead(text, this.o.teamId, deviceId);
      // Fiche abîmée : la dernière bonne reste, elle sera relue au passage suivant.
      if (head !== null || deviceId === this.o.deviceId || !this.heads_.has(deviceId)) this.heads_.set(deviceId, { stamp: head === null ? '' : stamp, at, head });
    }
  }

  private async runs(deviceId: string, scope: string, signal: AbortSignal): Promise<Run[]> {
    const [names] = await this.ask('listTeamDirs', { ...this.place, dirs: [{ deviceId, sub: [scope] }] }, signal);
    return runsOf(names!);
  }

  /** Lots de `from` à `to`, jusqu'au premier qui manque ou qui est abîmé, `readBytes` au plus. */
  private async collect(deviceId: string, scope: string, runs: readonly Run[], from: number, to: number, signal: AbortSignal): Promise<{ envelopes: Uint8Array[]; damaged: boolean }> {
    const envelopes: Uint8Array[] = [];
    const isLot = this.o.isLot?.(deviceId, scope) ?? (() => true);
    const isOwn = deviceId === this.o.deviceId;
    /** Fichiers abîmés déjà ouverts : un seul en couvre parfois des centaines de bons. */
    const broken = new Map<string, (Uint8Array | null)[] | null>();
    let size = 0;
    for (;;) {
      const need = from + envelopes.length;
      if (need > to || size >= FOLDER_LIMITS.readBytes) return { envelopes, damaged: false };
      const candidates = runs.filter((r) => r.from <= need && r.to >= need).sort((a, b) => b.to - a.to);
      const before = envelopes.length;
      let damaged = false;
      for (const run of candidates) {
        const dud = `${scope}/${run.name}`;
        if (isOwn && this.duds.has(dud)) {
          damaged = true;
          continue;
        }
        const known = broken.get(run.name);
        const parts = known !== undefined ? known : await this.fetch(deviceId, [scope], run.name, scope, FOLDER_LIMITS.runBytes + FOLDER_LIMITS.envelopeBytes, signal);
        if (parts === 'absent') continue;
        if (parts === null || parts.includes(null)) broken.set(run.name, parts);
        if (isOwn && !parts?.some((part) => part !== null)) this.duds.add(dud);
        for (const part of parts?.slice(need - run.from, to - run.from + 1) ?? []) {
          if (part === null || !isLot(part, from + envelopes.length) || (size > 0 && size + part.length > FOLDER_LIMITS.readBytes)) break;
          envelopes.push(part);
          size += part.length;
        }
        if (envelopes.length > before) break;
        damaged = true;
      }
      if (envelopes.length === before) return { envelopes, damaged };
    }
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

  /** Ordinateurs regardés avant tout autre dossier : celui-ci, ceux de l'équipe, puis ceux dont la fiche se lit déjà. */
  private get prefer(): string[] {
    return [this.o.deviceId, ...(this.o.devices?.() ?? []), ...[...this.heads_].filter(([id, { head }]) => head !== null && id !== this.o.deviceId).map(([id]) => id)];
  }

  private requireNames(scope: string, deviceId?: string): void {
    if (!isScope(scope) || (deviceId !== undefined && !isDeviceId(deviceId))) throw new PosError('VALIDATION', 'Portée ou ordinateur invalide.');
  }

  private blobAt({ scope, kind, name }: TeamBlobRef): { sub: string[]; file: string } {
    if (!isScope(scope) || !TEAM_BLOB_KINDS.includes(kind) || !isBlobName(name)) throw new PosError('VALIDATION', 'Contenu invalide.');
    return { sub: [scope, BLOB_DIRS[kind]], file: blobFile(name) };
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

const retired = (last?: number) => new TeamTransportError('retired', 'Ces envois ont déjà quitté le dossier de l’équipe. L’état complet doit être repris.', last);
const taken = (last: number) => new TeamTransportError('taken', 'Un autre envoi porte déjà ce numéro : cet Espace de travail a été restauré ou copié.', last);
const WRITES: ReadonlySet<GestureName> = new Set(['placeTeamFile', 'writeTeamSheet', 'dropTeamFiles']);

/** Une erreur du disque dite avec sa raison : le dossier de l'équipe, ou le disque de cet ordinateur. */
function explained(e: unknown, name: GestureName, workspace: string): unknown {
  const cause = teamFolderCause(e, WRITES.has(name));
  if (PosError.is(e)) return cause === null ? e : new TeamFolderAway(cause, (e.details as { path?: string } | undefined)?.path);
  const { code, path } = e as NodeJS.ErrnoException;
  // Lire le dossier ne remplit pas un disque : c'est celui du poste.
  if (path?.startsWith(workspace) || (name === 'bring' && ['ENOSPC', 'EDQUOT'].includes(code ?? ''))) {
    return new PosError('STORAGE', 'Le disque de cet ordinateur n’a pas pu être écrit ou lu : les échanges de l’équipe attendent. Vérifiez la place libre.', { reason: 'localDisk', code });
  }
  return cause === null ? e : new TeamFolderAway(cause);
}

const sameScopes = (a: Record<string, HeadScope>, b: Record<string, HeadScope>): boolean => {
  const text = (s: Record<string, HeadScope>) => JSON.stringify(Object.keys(s).sort().map((k) => [k, s[k]]));
  return text(a) === text(b);
};
