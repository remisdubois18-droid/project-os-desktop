/**
 * Fichier choisi, ou destination d'un export, sur un autre disque ou un serveur (D-490). Les modules lisent et écrivent leur fichier d'un
 * trait : un serveur coupé figerait toute la partie locale. Le programme à part apporte donc le fichier choisi dans un dossier privé du
 * poste, et y prend l'export terminé pour le poser à sa place. Le module travaille sur le poste, avec ses propres contrôles et messages ;
 * la réponse rendue à l'écran porte le chemin choisi.
 *
 * Un chemin est jugé sur son seul texte (`locationOf`) : un raccourci du poste qui mène à un serveur est lu à sa place, comme avant.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import type { ApiResponse } from '../../core/contracts/api';
import { RECORDING_MAX_BYTES } from '../../core/contracts/api/recordings';
import { PosError } from '../../core/contracts/errors';
import { guardedPathParams } from '../../core/contracts/path-access';
import type { PathFacts } from '../app/path-grants';
import type { Occupant } from '../shared/chosen';
import { stampSync } from '../shared/files-io';
import { sharedFolders, silence, wentSilent } from '../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../shared/gestures';
import { locationOf } from '../shared/location';
import { SHARED_FOLDER_RULES } from '../shared/rules';
import { LINK_REFUSAL } from '../util/bounded-file';
import { relationOf } from '../util/folder-relation';
import { isNetworkPath } from '../util/paths';
import { TEMP_SUFFIX, writeRefusal } from '../util/temp-files';
import { temporaryFolder } from '../util/private-dir';

/** `bring` : fichier apporté sur le poste ; `deliver` : export posé par le programme à part ; `probe` : le serveur répond-il ? ; `own` : le module s'en charge. */
export type PathWay = 'bring' | 'deliver' | 'probe' | 'own';

/**
 * Un fichier choisi est apporté, un export est posé. Autrement : le module mène lui-même ses accès par le programme à part (`own`), ou
 * l'accès reste direct et le serveur est seulement essayé juste avant (`probe`) : archives entières, qui prendraient deux fois leur place
 * sur le poste, fichiers d'échange gardés d'une fois sur l'autre, dossiers parcourus.
 */
const WAYS: Readonly<Record<string, PathWay>> = {
  'documents.setFolder.folderPath': 'own',
  'documents.checkFolder.folderPath': 'own',
  'documents.prepareFileOpen.path': 'own',
  'projectfolder.check.folderPath': 'own',
  'projectfolder.move.folderPath': 'own',
  'projectfolder.relocate.folderPath': 'own',
  'projectfolder.findFile.filePath': 'own',
  'projectcopy.look.folderPath': 'own',
  'projectcopy.open.folderPath': 'own',
  'projectcopy.take.folderPath': 'own',
  'workspace.open.documentsFolderPath': 'own',
  'workspace.openWithRecovery.documentsFolderPath': 'own',
  'backup.scheduleSet.destination': 'probe',
  'backup.create.destination': 'probe',
  'backup.inspect.path': 'probe',
  'backup.restore.path': 'probe',
  'backup.restore.documentsFolderPath': 'probe',
  'backup.exportProjectDossier.destination': 'probe',
  'backup.verifyProjectDossier.path': 'probe',
  'backup.verifyProjectDossier.destination': 'probe',
  'backup.replaceDamagedFile.source': 'probe',
  'connectors.inspect.filePath': 'probe',
  'connectors.create.filePath': 'probe',
  'connectors.update.filePath': 'probe',
  'connectors.m365Agenda.filePath': 'probe',
  'imports.scanDocuments.directory': 'probe',
  'imports.recordDocuments.directory': 'probe',
  'providers.localModelImport.directory': 'probe',
};

/** Ce qui est fait d'un paramètre de chemin gardé, quand il est sur un autre disque ou un serveur. */
export function wayOf(method: string, key: string): PathWay {
  const access = guardedPathParams(method)[key];
  return WAYS[`${method}.${key}`] ?? (access === 'read' ? 'bring' : access === 'write' ? 'deliver' : 'probe');
}

/** Dossiers réglés de l'espace ouvert : les documents et les fichiers de projet y sont déjà lus par le programme à part. */
export interface SettledFolders {
  documentsDir: string | null;
  projectFolders: readonly string[];
}

/** Méthodes qui inscrivent leur export au Journal avant que le fichier soit à sa place. */
export const JOURNALLED: ReadonlySet<string> = new Set(['packs.export', 'studio.exportPack', 'extensions.create', 'people.exportEverything', 'backup.exportData']);

interface Chosen {
  key: string;
  path: string;
  way: 'bring' | 'deliver' | 'probe';
}
/** Destination telle qu'elle a été vue : ce qui y était, et son image sur le poste. */
interface Mirror {
  path: string;
  dir: string;
  occupants: ReadonlyMap<string, Occupant>;
  /** Repères des fichiers de l'image : un fichier qui a gardé le sien n'a pas été écrit. */
  stamps: ReadonlyMap<string, string | null>;
}

export class ChosenFiles {
  /** `ownFolders` : dossiers du poste ; ce qui est sur les mêmes disques est lu et écrit à sa place. */
  constructor(private readonly ownFolders: () => readonly (string | null)[]) {}

  /** Le chemin est sur un autre disque que ceux du poste, ou sur un serveur. Texte seul. */
  isAway(path: unknown): path is string {
    if (typeof path !== 'string' || !(isAbsolute(path) || isNetworkPath(path))) return false;
    const at = locationOf(path);
    return ![...this.ownFolders(), homedir(), tmpdir()].some((own) => own !== null && locationOf(own) === at);
  }

  /** Chemins réels que la garde doit connaître ; `null` : aucun n'est ailleurs que sur le poste, rien n'est à attendre. */
  factsOf(paths: readonly unknown[], inBatch: boolean): Promise<PathFacts> | null {
    // Un chemin réseau écrit en toutes lettres n'est jamais touché avant d'avoir été choisi (D-425) : la garde le juge sur son texte.
    const away = [...new Set(paths)].filter((p): p is string => this.isAway(p) && !isNetworkPath(p));
    if (away.length === 0) return null;
    return Promise.all(
      away.map(async (path) => {
        const answer = await this.ask(path, 'whereAre', { paths: [path] }, inBatch, SHARED_FOLDER_RULES.probeMs).catch(() => null);
        return [path, answer?.[0] ?? null] as const;
      }),
    ).then((facts) => new Map(facts));
  }

  /** Mène l'appel ; `call` reçoit les paramètres, dont les chemins éloignés sont remplacés par leur image sur le poste. */
  async run(method: string, params: unknown, inBatch: boolean, settled: SettledFolders, call: (params: unknown) => Promise<ApiResponse>): Promise<ApiResponse> {
    const chosen = this.chosenIn(method, params, settled);
    if (chosen.length === 0) return call(params);
    let own: string | null = null;
    /** Dossier du poste → dossier choisi, pour la réponse. */
    const back: [string, string][] = [];
    const mirrors: Mirror[] = [];
    const local: Record<string, unknown> = { ...(params as Record<string, unknown>) };
    try {
      own = temporaryFolder('project-os-passage-');
      for (const [i, { key, path, way }] of chosen.entries()) {
        if (way === 'probe') {
          await this.ask(path, 'touch', { path }, inBatch, SHARED_FOLDER_RULES.probeMs);
          continue;
        }
        const dir = join(own, String(i));
        mkdirSync(dir, { mode: 0o700 });
        back.push([dir, dirname(path)]);
        local[key] = join(dir, basename(path));
        if (way === 'bring') await this.bring(path, local[key] as string, method.startsWith('documents.') ? null : RECORDING_MAX_BYTES, inBatch);
        else {
          const mirror = await this.mirror(path, dir, inBatch);
          if (mirror === null) {
            back.pop();
            local[key] = path;
          } else mirrors.push(mirror);
        }
      }
      const done = await call(local);
      if (!done.ok) return onPaths(done, back);
      try {
        for (const mirror of mirrors) await this.deliver(mirror, inBatch);
      } catch (e) {
        if (!PosError.is(e) || !JOURNALLED.has(method)) throw e;
        throw new PosError(e.code, `${e.message} Le Journal garde la trace de cet export, qui n’est pas arrivé.`, e.details);
      }
      return onPaths(done, back);
    } catch (e) {
      const refusal = PosError.is(e) ? e : new PosError('INTERNAL', 'Ce fichier n’a pas pu être lu ou écrit à cet emplacement. Rien n’a été enregistré.', { cause: e instanceof Error ? e.message : String(e) });
      return onPaths({ ok: false, error: refusal.toData() }, back);
    } finally {
      try {
        if (own !== null) rmSync(own, { recursive: true, force: true });
      } catch {
        /* fichier encore tenu par un antivirus : le dossier est privé, et dans le dossier provisoire du système */
      }
    }
  }

  private chosenIn(method: string, params: unknown, settled: SettledFolders): Chosen[] {
    if (params === null || typeof params !== 'object') return [];
    return Object.keys(guardedPathParams(method)).flatMap((key): Chosen[] => {
      const path = (params as Record<string, unknown>)[key];
      const way = wayOf(method, key);
      if (way === 'own' || !this.isAway(path) || (way === 'bring' && readByModule(method, path, settled))) return [];
      // Dossiers des documents : cette reprise les refuse comme destination, sur leur chemin d'origine.
      if (method === 'connectors.m365Fetch' && settled.documentsDir !== null && relationOf(path, settled.documentsDir) === 'inside') return [{ key, path, way: 'probe' }];
      return [{ key, path, way }];
    });
  }

  private async ask<N extends GestureName>(path: string, name: N, args: GestureArgs<N>, inBatch: boolean, silenceMs: number = SHARED_FOLDER_RULES.gestureMs): Promise<GestureResult<N>> {
    const limit = inBatch ? Math.min(silenceMs, SHARED_FOLDER_RULES.batchMs) : silenceMs;
    try {
      return await sharedFolders.ask(locationOf(path), dirname(path), name, args, { silenceMs: limit });
    } catch (e) {
      throw PosError.is(e) || !wentSilent(e) ? e : silence('location');
    }
  }

  /** `maxBytes` : la plus grande taille acceptée par un module, un son de réunion ; un document n'en a pas. */
  private async bring(path: string, target: string, maxBytes: number | null, inBatch: boolean): Promise<void> {
    let fetched: GestureResult<'fetchChosen'>;
    try {
      fetched = await this.ask(path, 'fetchChosen', { path, target, maxBytes }, inBatch, SHARED_FOLDER_RULES.chunkMs);
    } catch (e) {
      if (PosError.is(e)) throw e;
      throw new PosError('NOT_FOUND', `« ${basename(path)} » n’a pas pu être lu. Fermez-le s’il est ouvert dans un autre logiciel, puis réessayez.`, { path, cause: (e as Error).message });
    }
    if (fetched === 'link') throw new PosError('VALIDATION', LINK_REFUSAL(path), { path, link: true });
    if (typeof fetched === 'object') throw new PosError('VALIDATION', `« ${basename(path)} » est trop gros pour être lu par Project OS. Rien n’a été enregistré.`, { path, size: fetched.tooBig });
    // Absent, ou un dossier : le module le dit lui-même, avec ses mots.
    if (fetched === 'dir') mkdirSync(target);
  }

  /** Image d'une destination sur le poste ; `null` : elle mène à un disque du poste, où le module écrit lui-même. */
  private async mirror(path: string, dir: string, inBatch: boolean): Promise<Mirror | null> {
    const seen = await this.ask(path, 'lookAtTarget', { path }, inBatch);
    if (seen.folder !== 'there') {
      rmSync(dir, { recursive: true });
      if (seen.folder === 'notAFolder') writeFileSync(dir, '', { mode: 0o600 });
      return { path, dir, occupants: new Map(), stamps: new Map() };
    }
    if (!this.isAway(seen.real)) return null;
    const stamps = new Map<string, string | null>();
    for (const { name, kind, mode } of seen.occupants) {
      const at = join(dir, name);
      if (kind === 'link') throw new PosError('VALIDATION', LINK_REFUSAL(join(dirname(path), name)), { path: join(dirname(path), name), link: true });
      if (kind === 'dir') mkdirSync(at);
      else {
        writeFileSync(at, '', { mode: (mode & 0o200) === 0 ? 0o400 : 0o600 });
        stamps.set(name, stampSync(at));
      }
    }
    return { path, dir, occupants: new Map(seen.occupants.map((o) => [o.name, o])), stamps };
  }

  /** Pose ce que le module a écrit : un fichier neuf ne prend la place de rien, un remplacement attend le fichier qui a été vu. */
  private async deliver({ path, dir, occupants, stamps }: Mirror, inBatch: boolean): Promise<void> {
    const folder = dirname(path);
    for (const name of readdirSync(dir)) {
      const source = join(dir, name);
      const target = join(folder, name);
      const before = occupants.get(name);
      // Provisoire que le module n'a pas pu retirer : il n'est pas l'export.
      if (before === undefined && name.endsWith(TEMP_SUFFIX) && name !== basename(path)) continue;
      if (before?.kind === 'dir' || (before !== undefined && stampSync(source) === stamps.get(name))) continue;
      let done: 'written' | 'replaced' | 'taken' | 'notAFolder' | 'edited';
      try {
        done =
          before === undefined
            ? await this.ask(path, 'depositNew', { source, dir: folder, name, create: false }, inBatch, SHARED_FOLDER_RULES.chunkMs)
            : await this.ask(path, 'putBack', { source, target, stamp: before.stamp, mode: before.mode }, inBatch, SHARED_FOLDER_RULES.chunkMs);
      } catch (e) {
        throw PosError.is(e) ? e : writeRefusal(e, target, `« ${name} » n’a pas pu être écrit à cet emplacement. Vérifiez vos droits sur ce dossier et la place libre, puis réessayez.`, before !== undefined);
      }
      if (done === 'taken') throw new PosError('CONFLICT', `Le fichier « ${name} » existe déjà : rien n’a été remplacé.`, { path: target });
      if (done === 'edited') throw new PosError('CONFLICT', `Le fichier « ${name} » vient d’être modifié par quelqu’un d’autre : rien n’a été remplacé. Recommencez.`, { path: target });
    }
  }
}

/** Le module lit lui-même ce fichier par le programme à part, avec ses contrôles contre les liens d'un dossier réglé. */
function readByModule(method: string, path: string, { documentsDir, projectFolders }: SettledFolders): boolean {
  const under = (folder: string | null) => folder !== null && relationOf(path, folder) === 'inside';
  if (method.startsWith('projectfile.')) return under(documentsDir);
  return method.startsWith('documents.') && (under(documentsDir) || projectFolders.some(under));
}

/** La réponse, dont chaque texte porte le chemin choisi au lieu de son image. */
function onPaths(response: ApiResponse, back: readonly [string, string][]): ApiResponse {
  if (back.length === 0) return response;
  const given = (text: string): string => back.reduce((t, [local, chosen]) => t.split(`${local}${sep}`).join(chosen.endsWith(sep) ? chosen : `${chosen}${sep}`).split(local).join(chosen), text);
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return given(value);
    if (Array.isArray(value)) return value.map(walk);
    if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
  };
  return walk(response) as ApiResponse;
}
