/**
 * Anciennes versions des documents d'un projet, dans son dossier : `.project-os/versions/` (D-500). L'Espace de travail les garde dans son
 * magasin et fait foi ; le dossier en reçoit une copie, fermée avec la clé du projet, pour qu'il suffise à tout retrouver.
 *
 * Un fichier par contenu. Son nom est calculé avec la clé du projet à partir de l'empreinte du contenu : il ne dit rien à qui n'a pas la clé.
 * Un contenu n'est compté dans le dossier qu'une fois relu là, déchiffré et comparé à son empreinte. L'inverse se fait au même endroit : une
 * version qui manque ici, projet repris d'un autre ordinateur, est cherchée dans le dossier, contrôlée, puis rangée dans le magasin.
 *
 * Seul part du dossier un fichier que cette base y a inscrit et que plus rien n'y cite : ceux d'un autre poste restent.
 */
import { unprovenIn } from '../../workspace/awaited-contents';
import { createHash, createHmac } from 'node:crypto';
import { open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isProjectVersionName, PROJECT_VERSION_SUFFIX, type ProjectCopyState } from '../../../core/contracts/project-copy';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { pushTo } from '../../../core/domain/grouping';
import type { Db } from '../../db/sqlite';
import { existsSync } from '../../util/fs';
import { ASIDE_TABLE, FILES_ASIDE_TABLE } from '../../workspace/aside-events';
import { originalContents } from '../../workspace/document-contents';
import { forgetRepaired } from '../../workspace/file-checks';
import { damagedFilesOf, declaredLostFiles, insideWorkspace, reinstateRecoveredFiles } from '../../workspace/integrity';
import { isAltered, isUnreadable, isWhole, keptContentsOf, type KeptContents } from '../../workspace/kept-contents';
import type { WorkspaceSession } from '../../workspace/session';
import { contentUse } from '../../workspace/stored-contents';
import type { FolderAccess, FolderRow } from '../projectfolder/access';
import { copyError, derive } from './crypto';
import type { ProjectKeyring } from './key-file';
import { isUnbelievable, sealedHeaderOf } from './reread';
import { openSealed, sealedMaxBytes, sealParts } from './sealed-file';
import { isNoFolder, isOneFile, isVersionTemp, versionTemp, type AppDir, type ProjectStore, type StoreTarget } from './store';

export const VERSIONS_TABLE = 'project_copy_versions';

/** Durées proposées ; les essais les raccourcissent. */
export const VERSION_TIMES = {
  /** Travail d'une traite : ce qui attend des autres projets passe ensuite, puis celui-ci continue. */
  passMs: 60_000,
  /** Rien à faire d'après la base : le dossier est quand même relevé une fois par ouverture, puis une fois par jour. */
  listMs: 24 * 3600_000,
  /** Un fichier effacé peut être remis par une synchronisation en retard : son nom est encore cherché pendant ce temps. */
  goneMs: 30 * 24 * 3600_000,
};

/** `more` : il en reste, le temps est passé. `waiting` : à reprendre plus tard. */
export type VersionsPass = 'done' | 'more' | 'waiting';

interface Wanted {
  /** Ce qui cite ce contenu : une version, son fichier d'origine, ou un fichier d'une suite mise de côté. */
  owner: string;
  sha256: string;
  /** 0 : inconnue. */
  size: number;
  /** Place d'avant, en clair, dans l'Espace de travail. */
  rel: string;
}
interface Row {
  owner: string;
  name: string;
  key_id: string;
  checked: number;
  /** Version effacée : quand son fichier n'y était plus. */
  gone_at: string | null;
}

/** Clés de nom déjà tirées, le temps que vit leur trousseau. */
const nameKeys = new WeakMap<ProjectKeyring, Map<string, Uint8Array>>();
/** Nom d'un contenu dans le dossier, avec la clé `keyId` du projet. */
export function projectVersionName(ring: ProjectKeyring, keyId: string, sha256: string): string {
  const known = nameKeys.get(ring) ?? new Map<string, Uint8Array>();
  nameKeys.set(ring, known);
  const key = known.get(keyId) ?? derive(ring.key(keyId), Buffer.alloc(0), 'nom-version', ring.folderId, ring.projectId, keyId);
  known.set(keyId, key);
  return `${createHmac('sha256', key).update(sha256, 'utf8').digest('hex')}${PROJECT_VERSION_SUFFIX}`;
}
/** Noms possibles d'un contenu, le plus récent d'abord : une clé remplacée a pu fermer celui qui est dans le dossier. */
const namesOf = (ring: ProjectKeyring, sha256: string): string[] => [ring.keyId, ...ring.ids().filter((id) => id !== ring.keyId)].map((id) => projectVersionName(ring, id, sha256));

const VERSIONS = 'SELECT v.id AS owner, v.sha256, v.size, v.relative_path AS rel FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.project_id = ?';

/** Contenus que le dossier doit porter : versions, fichiers d'origine, et ceux d'une suite mise de côté qui peut encore être reprise. */
function wantedOf(db: Db, projectId: string): Wanted[] {
  const versions = db.all<Wanted>(`${VERSIONS} ORDER BY v.created_at DESC, v.id DESC`, projectId);
  const ids = new Set(versions.map((v) => v.owner));
  const isUnproven = unprovenIn(db);
  const originals = originalContents(db).flatMap(({ rel, sha256, by }) => {
    const version = rel.split('/')[4] ?? '';
    return ids.has(version) && by !== null && !isUnproven({ sha256, by }) ? [{ owner: `original:${version}`, sha256, size: 0, rel }] : [];
  });
  // Un fichier mis de côté avant la dernière suppression définitive part avec les copies de sa suite.
  const aside = db.all<Wanted>(
    `SELECT 'aside:' || path AS owner, sha256, 0 AS size, path AS rel FROM ${FILES_ASIDE_TABLE} WHERE of_project = ?1 AND path LIKE 'files/documents/%'
       AND set_aside_at > COALESCE((SELECT MAX(set_aside_at) FROM ${ASIDE_TABLE} WHERE of_project = ?1 AND dropped > 0), '')`,
    projectId,
  );
  // Un contenu d'ici qu'un collègue cite sans l'avoir montré n'entre pas dans le dossier du projet (D-538).
  return [...versions.filter((v) => !isUnproven({ sha256: v.sha256, by: { source: 'document_versions', owner: v.owner } })), ...originals, ...aside];
}

const rowsOf = (db: Db, folderId: string): Row[] => db.all<Row>(`SELECT owner, name, key_id, checked, gone_at FROM ${VERSIONS_TABLE} WHERE folder_id = ?`, folderId);
const forget = (db: Db, folderId: string, owner: string): unknown => db.run(`DELETE FROM ${VERSIONS_TABLE} WHERE folder_id = ? AND owner = ?`, folderId, owner);

const GONE = 'gone:';
/** Fichier à retirer, dit par son seul nom : plus rien n'y rappelle la version effacée. `at` : il n'est déjà plus là. */
const noteErased = (db: Db, { folder_id: folderId, project_id: projectId }: Pick<StoreTarget, 'folder_id' | 'project_id'>, { name, key_id: keyId }: Pick<Row, 'name' | 'key_id'>, at: string | null): unknown =>
  db.run(`INSERT OR IGNORE INTO ${VERSIONS_TABLE} (folder_id, owner, of_project, name, key_id, checked, gone_at) VALUES (?, ?, ?, ?, ?, 0, ?)`, folderId, `${GONE}${name}`, projectId, name, keyId, at);

/**
 * Éléments effacés pour de bon, avant que leurs versions ne partent de la base : tous les noms que leurs contenus ont pu recevoir sont notés, à
 * retirer du dossier. Même jamais inscrit (relevé manqué à la reprise, fichier d'un autre poste arrivé en retard), aucun n'y reste. `rings` :
 * trousseaux des dossiers que ce projet a eus ; `current` : celui d'aujourd'hui, où d'anciens rattachements ont pu en laisser.
 */
export function eraseVersions(db: Db, projectId: string, itemIds: readonly string[], rings: readonly ProjectKeyring[], current: string | null): void {
  const ids = new Set(itemIds);
  const wanted = wantedOf(db, projectId);
  const gone = wanted.filter((w) => w.rel.split('/').some((part) => ids.has(part)));
  const owners = new Set(gone.map((w) => w.owner));
  // Encore cité par autre chose : son fichier reste, c'est peut-être le seul bon.
  const cited = new Set(wanted.flatMap((w) => (owners.has(w.owner) ? [] : [w.sha256])));
  const shared = new Set(gone.flatMap((w) => (cited.has(w.sha256) ? [w.owner] : [])));
  for (const r of db.all<Row & { folder_id: string }>(`SELECT folder_id, owner, name, key_id FROM ${VERSIONS_TABLE} WHERE of_project = ?`, projectId)) {
    if (!owners.has(r.owner)) continue;
    forget(db, r.folder_id, r.owner);
    if (!shared.has(r.owner)) noteErased(db, { folder_id: r.folder_id, project_id: projectId }, r, null);
  }
  for (const sha256 of new Set(gone.map((w) => w.sha256))) {
    if (cited.has(sha256)) continue;
    for (const ring of rings) {
      for (const keyId of ring.ids()) {
        const row = { name: projectVersionName(ring, keyId, sha256), key_id: keyId };
        for (const folderId of new Set([ring.folderId, ...(current === null ? [] : [current])])) noteErased(db, { folder_id: folderId, project_id: projectId }, row, null);
      }
    }
  }
}

/** Ce dossier prend un nouvel identifiant, ou en remplace un autre : les fichiers effacés à en retirer le suivent. L'autre dossier garde les siens. */
export const adoptErased = (db: Db, { folder_id: folderId, project_id: projectId }: Pick<StoreTarget, 'folder_id' | 'project_id'>): unknown =>
  db.run(
    `INSERT OR IGNORE INTO ${VERSIONS_TABLE} (folder_id, owner, of_project, name, key_id, checked, gone_at)
       SELECT ?, owner, of_project, name, key_id, 0, NULL FROM ${VERSIONS_TABLE} WHERE of_project = ? AND folder_id <> ? AND owner LIKE '${GONE}%'`,
    folderId,
    projectId,
    folderId,
  );

/**
 * À la reprise du dossier : ce que la base en savait est à revoir. Les versions trouvées parmi `names` sont inscrites, pour qu'une suppression
 * définitive les y retire même avant leur contrôle. Restent aussi les fichiers à retirer, même notés sous un ancien rattachement. `names` :
 * `null`, le dossier n'a pas pu être relevé.
 */
export function noteFound(db: Db, target: StoreTarget, ring: ProjectKeyring, names: ReadonlySet<string> | null): void {
  db.run(`UPDATE ${VERSIONS_TABLE} SET checked = 0 WHERE folder_id = ?`, target.folder_id);
  adoptErased(db, target);
  if (names === null) return;
  const wanted = wantedOf(db, target.project_id);
  const cited = new Set(wanted.map((w) => w.owner));
  for (const r of rowsOf(db, target.folder_id)) if (cited.has(r.owner)) forget(db, target.folder_id, r.owner);
  for (const w of wanted) {
    const keyId = [ring.keyId, ...ring.ids()].find((id) => names.has(projectVersionName(ring, id, w.sha256)));
    if (keyId !== undefined) inscribe(db, target, w.owner, projectVersionName(ring, keyId, w.sha256), keyId, false);
  }
}
/** Ce contenu est dans le dossier, d'après son nom. */
export const isAmong = (ring: ProjectKeyring, names: ReadonlySet<string>, sha256: string): boolean => namesOf(ring, sha256).some((name) => names.has(name));

const inscribe = (db: Db, { folder_id: folderId, project_id: projectId }: StoreTarget, owner: string, name: string, keyId: string, checked: boolean): unknown =>
  db.run(`INSERT OR REPLACE INTO ${VERSIONS_TABLE} (folder_id, owner, of_project, name, key_id, checked) VALUES (?, ?, ?, ?, ?, ?)`, folderId, owner, projectId, name, keyId, checked ? 1 : 0);

/** Le contenu lu dans l'Espace de travail ne peut pas être déposé : « Fichiers à vérifier » s'en occupe. */
const isLocalFault = (e: unknown): boolean => isAltered(e) || isUnreadable(e) || (PosError.is(e) && (e.details as { reason?: string } | undefined)?.reason === 'missing');

/** Ce contenu est ici, relu en entier à l'instant : son exemplaire du dossier peut partir. */
const isSafeHere = (contents: KeptContents, sha256: string): Promise<boolean> => (contents.holds(sha256) ? isWhole(contents, sha256).catch(() => false) : Promise.resolve(false));

const breathe = () => new Promise<void>((done) => setImmediate(done));

/** Ce qu'une session sait déjà des versions d'un projet : rien n'est regardé deux fois dans la journée, sauf demande. */
class Known {
  readonly since = Date.now();
  /** Le dossier a été relevé en entier, et tout y était. */
  listed = false;
  /** Contenus vus dans l'Espace de travail. */
  readonly here = new Set<string>();
  /** Versions qui n'ont pu être ni déposées, ni rapportées : illisibles là où elles sont. */
  readonly unfit = new Set<string>();
  /** Versions qui ne sont ni dans l'Espace de travail, ni dans ce dossier. */
  readonly absent = new Set<string>();
  /** Versions dont le fichier a été refusé : les autres passent avant. */
  readonly refused = new Set<string>();
}

export class ProjectVersions {
  private readonly known = new Map<string, Known>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly access: FolderAccess,
    private readonly files: ProjectStore,
    /** Trousseaux des anciens rattachements du projet. */
    private readonly former: (projectId: string, folderId: string) => ProjectKeyring[],
  ) {}

  /** Des fichiers effacés sont encore à retirer du dossier. */
  owes(folderId: string): boolean {
    return this.s.db.get(`SELECT 1 AS x FROM ${VERSIONS_TABLE} WHERE folder_id = ? AND gone_at IS NULL AND owner LIKE '${GONE}%' LIMIT 1`, folderId) !== undefined;
  }

  /** Juste avant la fermeture : les fichiers effacés partent, rien n'est déposé. */
  async clean(folder: FolderRow, ring: ProjectKeyring, tag: string, check: () => void, signal: AbortSignal): Promise<void> {
    const contents = keptContentsOf(this.s.db);
    if (contents === null) return;
    const wanted = new Map(wantedOf(this.s.db, folder.project_id).map((w) => [w.owner, w]));
    await this.files.enter(folder, true, async (dir) => {
      check();
      await new Pass(this.s, this.access, folder, ring, tag, contents, dir.versions(), check, new Known(), () => this.former(folder.project_id, folder.folder_id)).leaveErased(wanted);
    }, signal);
  }

  /** Le dossier vient d'être choisi, retrouvé ou rebranché : ce que la session en sait est à revoir. */
  recheck(projectId: string): void {
    this.known.delete(projectId);
  }

  /**
   * Versions du projet : `left`, pas encore dans le dossier ou pas encore relues ; `unfit`, illisibles là où elles sont ; `absent`,
   * ni ici ni là. Une version perdue pour de bon n'est plus attendue. D'après la base et la session seules.
   */
  state(projectId: string, folderId: string): ProjectCopyState['versions'] {
    const { db } = this.s;
    const lost = new Set(declaredLostFiles(db).map((f) => f.path));
    const rows = db.all<{ id: string; rel: string; checked: number | null }>(
      `SELECT v.id, v.relative_path AS rel, (SELECT checked FROM ${VERSIONS_TABLE} p WHERE p.folder_id = ? AND p.owner = v.id) AS checked
         FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.project_id = ?`,
      folderId,
      projectId,
    );
    const awaited = rows.filter((r) => r.checked !== null || !lost.has(r.rel));
    const left = awaited.filter((r) => r.checked !== 1);
    const known = this.known.get(projectId);
    const unfit = left.filter((r) => known?.unfit.has(r.id)).length;
    const absent = left.filter((r) => known?.absent.has(r.id)).length;
    return { total: awaited.length, left: left.length - unfit - absent, unfit, absent };
  }

  /**
   * Met le dossier d'accord avec la base : retire ce que plus rien ne cite, dépose ce qui manque, rapporte ce qui n'est que là. `tag` :
   * empreinte de ce poste ; `asked` : la personne veut que le dossier soit regardé ; `check` lève dès que le travail doit s'arrêter.
   */
  async sync(folder: FolderRow, ring: ProjectKeyring, tag: string, asked: boolean, check: () => void, signal: AbortSignal): Promise<VersionsPass> {
    const contents = keptContentsOf(this.s.db);
    if (contents === null) return 'done';
    const { project_id: projectId, folder_id: folderId } = folder;
    const wanted = new Map(wantedOf(this.s.db, projectId).map((w) => [w.owner, w]));
    const rows = rowsOf(this.s.db, folderId);
    if (wanted.size === 0 && rows.length === 0) return 'done';
    let known = this.known.get(projectId);
    if (known === undefined || asked || Date.now() - known.since > VERSION_TIMES.listMs) this.known.set(projectId, (known = new Known()));
    // Un contenu trouvé abîmé par le contrôle des fichiers n'est pas « ici » : le dossier en a peut-être un bon.
    const damaged = new Set(damagedFilesOf(this.s.db).flatMap((p) => p.sha256 ?? []));
    let looked = 0;
    for (const { sha256 } of wanted.values()) {
      if (damaged.has(sha256)) known.here.delete(sha256);
      else if (!known.here.has(sha256)) {
        if (contents.holds(sha256)) known.here.add(sha256);
        if (++looked % 100 === 0) {
          await breathe();
          check();
        }
      }
    }
    const { here, unfit } = known;
    const settled = new Set(rows.filter((r) => r.checked === 1 && ring.has(r.key_id)).map((r) => r.owner));
    const agrees = rows.every((r) => wanted.has(r.owner) || r.gone_at !== null) && [...wanted.values()].every((w) => unfit.has(w.owner) || (settled.has(w.owner) && here.has(w.sha256)));
    if (agrees && known.listed) return 'done';
    const entered = await this.files.enter(folder, true, async (dir) => {
      check();
      const result = await new Pass(this.s, this.access, folder, ring, tag, contents, dir.versions(), check, known, () => this.former(projectId, folderId)).run(wanted);
      if (result === 'done') known.listed = true;
      return result;
    }, signal);
    if ('waiting' in entered) return signal.aborted ? 'more' : 'waiting';
    return entered.value;
  }
}

/** Un passage dans `.project-os/versions/`. */
class Pass {
  /** Noms présents. */
  private present = new Set<string>();
  /** Fichiers déjà relus, avec la clé qui les ferme. */
  private readonly good = new Map<string, string>();
  /** Quelque chose est resté en plan. */
  private later = false;
  private readonly brought = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly access: FolderAccess,
    private readonly folder: StoreTarget,
    private readonly ring: ProjectKeyring,
    private readonly tag: string,
    private readonly contents: KeptContents,
    private readonly dir: AppDir,
    private readonly check: () => void,
    private readonly known: Known,
    /** Trousseaux d'anciens rattachements, dont ce dossier a pu garder des fichiers. */
    private readonly former: () => readonly ProjectKeyring[] = () => [],
  ) {}

  async run(wanted: ReadonlyMap<string, Wanted>): Promise<VersionsPass> {
    const until = Date.now() + VERSION_TIMES.passMs;
    const listed = await this.dir.list();
    this.check();
    this.present = new Set(listed.names.filter(isProjectVersionName));
    // Laissés par un arrêt brutal de ce poste : un seul dépôt à la fois, aucun ne s'en sert encore.
    for (const name of listed.names) if (isVersionTemp(name, this.tag)) await this.dir.remove(name, null).catch(() => this.check());
    const kept = await this.retire(wanted, !listed.more);
    let result: VersionsPass = 'done';
    try {
      const { refused, unfit, here } = this.known;
      const todo = [...wanted.values()].filter((w) => !unfit.has(w.owner) && !(kept.has(w.owner) && here.has(w.sha256)));
      const queue = [...todo.filter((w) => !refused.has(w.owner)), ...todo.filter((w) => refused.has(w.owner))];
      for (const [i, w] of queue.entries()) {
        this.check();
        if (Date.now() > until) {
          // Il ne reste que des fichiers refusés : les redemander aussitôt n'y changerait rien.
          if (queue.slice(i).some((next) => !refused.has(next.owner))) result = 'more';
          else this.later = true;
          break;
        }
        try {
          await this.settle(w);
          refused.delete(w.owner);
        } catch (e) {
          await this.pastOne(e);
          refused.add(w.owner);
          this.later = true;
        }
      }
    } finally {
      await this.reinstate();
    }
    return result === 'done' && this.later ? 'waiting' : result;
  }

  /** Le temps presse : seuls partent les fichiers effacés. */
  async leaveErased(wanted: ReadonlyMap<string, Wanted>): Promise<void> {
    const listed = await this.dir.list();
    this.check();
    this.present = new Set(listed.names);
    await this.retire(wanted, !listed.more, true);
  }

  /**
   * Avant de quitter le dossier : rapporte ici ce que ce poste n'a que là, ou n'a qu'abîmé. Rend les noms, parmi `names`, de ce qui n'a pas pu
   * l'être : ces fichiers restent, ils sont peut-être les seuls.
   */
  async bringAll(wanted: readonly Wanted[], names: ReadonlySet<string>): Promise<ReadonlySet<string>> {
    const stay = new Set<string>();
    const done = new Set<string>();
    try {
      for (const w of wanted) {
        const there = namesOf(this.ring, w.sha256).filter((name) => names.has(name));
        if (there.length === 0 || done.has(w.sha256)) continue;
        done.add(w.sha256);
        this.check();
        let safe = await isSafeHere(this.contents, w.sha256);
        for (const name of there) {
          if (safe) break;
          try {
            safe = (await this.reread(name, w, true)) !== null;
          } catch (e) {
            await this.pastOne(e);
          }
        }
        if (!safe) there.forEach((name) => stay.add(name));
      }
    } finally {
      await this.reinstate();
    }
    return stay;
  }

  /** Une version rapportée n'est plus ni déclarée perdue, ni à vérifier. */
  private async reinstate(): Promise<void> {
    if (this.brought.size === 0 || this.s.isClosed || this.s.lockLost) return;
    const { db, info } = this.s;
    this.brought.forEach((sha256) => forgetRepaired(db, info.directory, sha256));
    await this.access.write(() => reinstateRecoveredFiles(db, info.directory));
  }

  /**
   * Retire ce que plus rien ne cite et oublie ce qui a disparu. Rend ce qui est là et déjà relu. `all` : le relevé est complet ; `erasedOnly` :
   * le temps presse, seul ce qui a été effacé part.
   */
  private async retire(wanted: ReadonlyMap<string, Wanted>, all: boolean, erasedOnly = false): Promise<ReadonlySet<string>> {
    const { db } = this.s;
    const now = this.s.now();
    const rows = rowsOf(db, this.folder.folder_id);
    const missing = (r: Row) => all && !this.present.has(r.name);
    const stays = (r: Row) => !missing(r) && wanted.has(r.owner) && this.ring.has(r.key_id);
    // Un disque retiré répond « absent » pour tout ce qu'il portait.
    if (rows.some(missing)) await this.dir.confirm();
    const named = new Set(rows.filter(stays).map((r) => r.name));
    const over = rows.filter((r) => !stays(r));
    const cited = new Set<string>();
    if (over.some((r) => !wanted.has(r.owner))) {
      const rings = [this.ring, ...this.former()];
      for (const w of wanted.values()) for (const ring of rings) namesOf(ring, w.sha256).forEach((name) => cited.add(name));
    }
    const out: Row[] = [];
    const erased: Row[] = [];
    const removed = new Set<string>();
    const left = new Set<string>();
    for (const r of over) {
      const w = wanted.get(r.owner);
      // Un contenu qu'autre chose cite encore porte le même nom : son fichier reste.
      if (named.has(r.name) || (w === undefined && cited.has(r.name)) || (w !== undefined && missing(r))) {
        out.push(r);
        continue;
      }
      if (w !== undefined && erasedOnly) continue;
      if (!missing(r) && !removed.has(r.name) && !left.has(r.name)) {
        this.check();
        try {
          // Fermé avec une clé que le fichier de clé ne garde plus : illisible pour tous, il est refait une fois son contenu sûr ici.
          if (w !== undefined && !(await isSafeHere(this.contents, w.sha256))) left.add(r.name);
          else {
            // Pas vu dans un relevé coupé : demandé quand même, par son nom.
            await this.dir.remove(r.name, null);
            this.present.delete(r.name);
            removed.add(r.name);
          }
        } catch {
          // Tenu par une synchronisation ou un antivirus : au passage suivant.
          this.check();
          this.later = true;
          left.add(r.name);
        }
      }
      if (left.has(r.name)) continue;
      if (w !== undefined) out.push(r);
      else if (r.gone_at === null || removed.has(r.name)) erased.push(r);
      else if (Date.parse(now) - Date.parse(r.gone_at) > VERSION_TIMES.goneMs) out.push(r);
    }
    if (out.length + erased.length > 0) {
      await this.access.write(() => {
        for (const r of [...out, ...erased]) forget(db, this.folder.folder_id, r.owner);
        for (const r of erased) noteErased(db, this.folder, r, now);
      });
    }
    const sure = rows.filter((r) => stays(r) && r.checked === 1);
    for (const r of sure) this.good.set(r.name, r.key_id);
    return new Set(sure.map((r) => r.owner));
  }

  /** Un fichier refusé ou illisible n'arrête pas les autres ; un dossier qui ne répond plus, un disque plein ou un abandon, si. */
  private async pastOne(e: unknown): Promise<void> {
    this.check();
    if (!isOneFile(e)) throw e;
    await this.dir.confirm();
  }

  /** Dernier recours : un exemplaire d'un ancien rattachement de ce dossier, rangé ici. */
  private async fromFormer(w: Wanted): Promise<boolean> {
    for (const ring of this.former()) {
      for (const name of namesOf(ring, w.sha256)) if (this.present.has(name) && (await this.reread(name, w, true, ring)) !== null) return true;
    }
    return false;
  }

  private async settle(w: Wanted): Promise<void> {
    const here = this.known.here.has(w.sha256);
    this.known.absent.delete(w.owner);
    const found = namesOf(this.ring, w.sha256).find((name) => this.present.has(name));
    if (found !== undefined) {
      const keyId = (here ? this.good.get(found) : undefined) ?? (await this.reread(found, w, !here));
      if (keyId !== null) return this.inscribe(w.owner, found, keyId, true);
      // Abîmé dans le dossier : refait, si celui d'ici est entier.
      if (!(await isSafeHere(this.contents, w.sha256)) && !(await this.fromFormer(w))) return void this.known.unfit.add(w.owner);
      await this.dir.remove(found, null);
      this.present.delete(found);
      return this.deposit(w);
    }
    if (here || (await this.fromFormer(w))) return this.deposit(w);
    // Abîmée ici et absente du dossier. Ou encore en clair, le temps du passage qui suit l'ouverture. Sinon la version n'est
    // nulle part ici : restée sur l'autre ordinateur, ou dans le dossier des documents commun (D-33), que cette application ne copie pas.
    if (this.contents.holds(w.sha256)) this.known.unfit.add(w.owner);
    else if (existsSync(insideWorkspace(this.s.info.directory, w.rel))) this.later = true;
    else this.known.absent.add(w.owner);
  }

  private async deposit(w: Wanted, again = false): Promise<void> {
    const name = projectVersionName(this.ring, this.ring.keyId, w.sha256);
    // Inscrit avant d'être écrit : après un arrêt au milieu, une suppression définitive sait encore quoi retirer.
    await this.inscribe(w.owner, name, this.ring.keyId, false);
    const still = () => {
      try {
        this.check();
        return true;
      } catch {
        return false;
      }
    };
    try {
      const { parts } = sealParts(this.ring, 'version', this.contents.blocks(w.sha256), 'none');
      const written = await this.dir.write(name, parts, still, versionTemp(this.tag, name));
      this.check();
      // Nom pris : posé entre-temps par un autre poste, ou pas vu dans un relevé coupé.
      if (written === null) {
        this.present.add(name);
        const keyId = await this.reread(name, w, false);
        if (keyId === null) this.later = true;
        else await this.inscribe(w.owner, name, keyId, true);
        return;
      }
    } catch (e) {
      if (!isLocalFault(e)) throw e;
      if (!again && (await this.fromFormer(w))) return this.deposit(w, true);
      this.known.unfit.add(w.owner);
      return;
    }
    if ((await this.reread(name, w, false)) === null) {
      await this.dir.remove(name, null).catch(() => undefined);
      this.later = true;
      return;
    }
    this.present.add(name);
    await this.inscribe(w.owner, name, this.ring.keyId, true);
  }

  private inscribe(owner: string, name: string, keyId: string, checked: boolean): Promise<void> {
    return this.access.write(() => {
      this.check();
      inscribe(this.s.db, this.folder, owner, name, keyId, checked);
    });
  }

  /**
   * Relit un fichier du dossier en entier et le compare à l'empreinte attendue. Rend la clé qui le ferme ; `null` : absent, abîmé, ou un autre
   * contenu. `keep` : il manque ici, il est rangé dans le magasin.
   */
  private async reread(name: string, { sha256, size }: Wanted, keep: boolean, ring = this.ring): Promise<string | null> {
    const most = size > 0 ? size : UNKNOWN_SIZE;
    const clear = keep ? join(this.contents.privateDir(), newId()) : null;
    try {
      const keyId = await this.dir.read(name, sealedMaxBytes(most), async (parts, bytes) => {
        const { header, content } = await openSealed(parts, bytes, ring, 'version', most);
        const output = clear === null ? null : await open(clear, 'wx', 0o600);
        const hash = createHash('sha256');
        let read = 0;
        try {
          for await (const part of content) {
            this.check();
            hash.update(part);
            read += part.length;
            await output?.writeFile(part);
          }
        } finally {
          await output?.close();
          await content.return(undefined).catch(() => undefined);
        }
        if (hash.digest('hex') !== sha256) throw copyError('altered');
        if (clear !== null) {
          this.access.requireOwned();
          // Effacé pour de bon pendant la lecture : il ne revient pas.
          if (contentUse(this.s.db, sha256) === 'free') throw copyError('altered');
          this.contents.put({ sha256, size: read }, { path: clear });
          this.brought.add(sha256);
          this.known.here.add(sha256);
        }
        return header.keyId;
      });
      if (keyId === null) await this.dir.confirm();
      else this.good.set(name, keyId);
      return keyId;
    } catch (e) {
      this.check();
      if (!isUnbelievable(e)) throw e;
      return null;
    } finally {
      if (clear !== null) await rm(clear, { force: true }).catch(() => undefined);
    }
  }
}
/** Taille d'un fichier d'origine ou mis de côté : elle n'est pas notée. */
const UNKNOWN_SIZE = 4 * 1024 ** 3;

/* ------------------------------------------------------------------ Retrait */

/** Ce fichier de `versions/` est-il à ce projet ? Un fichier illisible, au nom exact, est le sien : la fiche du dossier le dit. */
async function ownedVersion(dir: AppDir, name: string, target: StoreTarget): Promise<{ mine: boolean; folderId: string | null; keyId: string | null }> {
  try {
    const header = await sealedHeaderOf(dir, name);
    return { mine: header === null || header.projectId === target.project_id, folderId: header?.folderId ?? null, keyId: header?.keyId ?? null };
  } catch (e) {
    if (!isUnbelievable(e)) throw e;
    return { mine: true, folderId: null, keyId: null };
  }
}

/**
 * Le dossier n'est plus à ce projet. `erased` : tout ce qui est à lui part, même posé par un autre poste. Sinon seulement ce que la base y a
 * inscrit, sous l'un des identifiants `ids`, et seulement une fois chaque contenu rangé ici ; `ringOf` : trousseau de chacun. `left` : à
 * reprendre ; `others` : versions laissées, que cette base ne connaît pas ou n'a pas pu rapporter.
 */
export async function withdrawVersions(s: WorkspaceSession, access: FolderAccess, app: AppDir, target: StoreTarget, how: { erased: true } | { erased: false; ids: readonly string[]; ringOf: (folderId: string) => ProjectKeyring | null }): Promise<{ left: string[]; others: number }> {
  const { erased } = how;
  const ids = how.erased ? [] : how.ids;
  const rows = ids.flatMap((id) => rowsOf(s.db, id));
  const dir = app.versions();
  let listed;
  try {
    listed = await dir.list();
  } catch (e) {
    if (!isNoFolder(e)) throw e;
    // Un lien ou un fichier a pris la place du sous-dossier : il n'est pas à l'application, elle le laisse. `.project-os` lui-même est contrôlé.
    await app.list();
    return { left: [], others: rows.length > 0 ? 1 : 0 };
  }
  // Une version encore citée ne quitte le dossier qu'une fois son contenu relu ici.
  const stay = new Set<string>();
  const contents = keptContentsOf(s.db);
  if (!how.erased && contents !== null) {
    const names = new Set(listed.names);
    const wanted = new Map(wantedOf(s.db, target.project_id).map((w) => [w.owner, w]));
    for (const id of ids) {
      const ring = how.ringOf(id);
      // Sans sa clé, un fichier ne se rapporte pas : il reste si son contenu n'est pas sûr ici.
      for (const r of rowsOf(s.db, id)) if (wanted.has(r.owner) && !ring?.has(r.key_id) && !(await isSafeHere(contents, wanted.get(r.owner)!.sha256))) stay.add(r.name);
      if (ring === null) continue;
      const pass = new Pass(s, access, { ...target, folder_id: id }, ring, '', contents, dir, () => access.requireOwned(), new Known());
      (await pass.bringAll([...wanted.values()], names)).forEach((name) => stay.add(name));
    }
  }
  const left: string[] = listed.more ? [PROJECT_VERSION_SUFFIX] : [];
  const mine = new Set(rows.map((r) => r.name));
  let { others } = listed;
  for (const name of listed.names) {
    // Provisoire laissé par un arrêt brutal : ce dossier est quitté, plus rien ne viendra le reprendre.
    const leftover = isVersionTemp(name, null);
    if (!isProjectVersionName(name) && !leftover) continue;
    try {
      if (!leftover && !(erased ? (await ownedVersion(dir, name, target)).mine : mine.has(name) && !stay.has(name))) {
        others += 1;
        continue;
      }
      await dir.remove(name, null);
    } catch (e) {
      if (s.isClosed || s.lockLost) throw e;
      left.push(name);
    }
  }
  if (left.length > 0) return { left, others };
  if (ids.length > 0 && stay.size === 0) await access.write(() => ids.forEach((id) => s.db.run(`DELETE FROM ${VERSIONS_TABLE} WHERE folder_id = ?`, id)));
  await dir.leave();
  return { left, others };
}

/**
 * Versions laissées par d'anciens rattachements de ce dossier à ce projet. Une version encore citée n'en part qu'une fois son contenu relu ici,
 * rapporté s'il le faut. Rend les rattachements dont un fichier reste, avec sa clé ; `null` : dossier vu en partie, toutes les clés restent.
 */
export async function withdrawFormerVersions(s: WorkspaceSession, access: FolderAccess, app: AppDir, target: StoreTarget, ringOf: (folderId: string) => ProjectKeyring | null): Promise<ReadonlySet<string> | null> {
  const dir = app.versions();
  let listed;
  try {
    listed = await dir.list();
  } catch (e) {
    if (!isNoFolder(e)) throw e;
    // Ce lien ou ce fichier n'est pas à l'application. `.project-os` lui-même est contrôlé.
    await app.list();
    return new Set();
  }
  const former = new Map<string, { name: string; keyId: string | null }[]>();
  let unknown = false;
  for (const name of listed.names.filter(isProjectVersionName)) {
    const { mine, folderId, keyId } = await ownedVersion(dir, name, target);
    // Illisible ou pas encore entier : on ne sait pas quelle clé l'ouvre.
    if (folderId === null) unknown ||= mine;
    else if (mine && folderId !== target.folder_id) pushTo(former, folderId, { name, keyId });
  }
  const contents = keptContentsOf(s.db);
  const wanted = wantedOf(s.db, target.project_id);
  const kept = new Set<string>();
  /** Sans la clé de ces fichiers, rien ne dit ce qu'ils portent : ils ne partent que si aucune version ne manque ici. */
  const allSafe = async (): Promise<boolean> => {
    for (const { sha256 } of wanted) if (contents !== null && !(await isSafeHere(contents, sha256))) return false;
    return true;
  };
  for (const [folderId, files] of former) {
    const ring = ringOf(folderId);
    const names = files.map((f) => f.name);
    const stay = new Set<string>();
    if (ring !== null && contents !== null) (await new Pass(s, access, { ...target, folder_id: folderId }, ring, '', contents, dir, () => access.requireOwned(), new Known()).bringAll(wanted, new Set(names))).forEach((name) => stay.add(name));
    const closed = files.filter((f) => f.keyId === null || !ring?.has(f.keyId));
    if (closed.length > 0 && !(await allSafe())) closed.forEach((f) => stay.add(f.name));
    if (stay.size > 0) kept.add(folderId);
    for (const name of names) if (!stay.has(name)) await dir.remove(name, null);
  }
  return listed.more || (unknown && !(await allSafe())) ? null : kept;
}
