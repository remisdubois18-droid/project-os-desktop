/**
 * Fichiers des dossiers de projet pour une sauvegarde (D-485). Ils y entrent sous le chemin qu'ils auraient dans l'Espace de travail :
 * une restauration les y remet, sans rien écrire dans un dossier de projet.
 *
 * Un fichier identique à une version déjà gardée est pris dans l'Espace de travail ; seul un fichier modifié est recopié, d'abord dans
 * un dossier privé du poste : un serveur qui se coupe au milieu ne fait pas échouer la sauvegarde.
 */
import { rmSync, statSync } from '../../util/fs';
import { join, relative, sep } from 'node:path';
import { PROJECT_FOLDER_CAUSES } from '../../../core/contracts/project-folder';
import { PosError } from '../../../core/contracts/errors';
import { awayFromQueue } from '../../shared/call-place';
import { COPY_HOOKS, explainCopy } from '../../shared/files-io';
import type { GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import { sharedDocumentPath } from '../../workspace/integrity';
import { isWhole, keptContentsOf, keptSha } from '../../workspace/kept-contents';
import { backupControlOf, type FolderBackup, type FolderBackupControl, type FolderBackupReport } from '../../workspace/project-folders';
import { blocksReading, type FolderAccess } from './access';
import { trackedFiles } from './tracked';
import { temporaryFolder } from '../../util/private-dir';

/**
 * Temps laissé au dossier d'un projet. Un dossier muet est déjà abandonné par `shared/folders.ts` ; celui-ci répond, mais si lentement
 * que les autres projets attendraient. Mesuré à 1,3 s par fichier au pire (`DOSSIER_RESEAU_ESSAIS.md`) : plus de mille fichiers.
 */
export const BACKUP_FOLDER_LIMIT = { ms: 30 * 60_000 };
const tooSlow = () => new PosError('NOT_FOUND', 'Son dossier répond trop lentement. Vérifiez la connexion à ce dossier, puis refaites une sauvegarde.', { reason: 'tooSlow' });

/**
 * Rend `work`, ou l'abandon une fois `limit` passée. La course entière se mène hors de la file des opérations de l'écran : abandonné ou
 * non, le relevé y reprend sa place avant de relire la base.
 */
function beforeLimit<T>(limit: number, work: () => Promise<T>): Promise<T> {
  if (Date.now() >= limit) return Promise.reject(tooSlow());
  return awayFromQueue(async () => {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, fail) => void (timer = setTimeout(() => fail(tooSlow()), limit - Date.now())));
    try {
      return await Promise.race([work(), late]);
    } finally {
      clearTimeout(timer);
    }
  });
}

/** Arrête un relevé dont plus personne n'a besoin : sauvegarde annulée, Espace de travail fermé. */
function requireWanted(access: FolderAccess, control: FolderBackupControl | null): void {
  if (control?.signal?.aborted) throw new PosError('CANCELLED', 'Opération annulée à votre demande.', { cancelled: true });
  access.requireOpen();
}

/** `spent` : temps déjà passé sur chaque projet ; la limite vaut pour tous les relevés d'une même sauvegarde. */
async function collectBackup(access: FolderAccess, control: FolderBackupControl | null, spent: Map<string, number>): Promise<FolderBackup> {
  const { s } = access;
  const directory = temporaryFolder('project-os-sauvegarde-', control?.workDir());
  const dispose = () => {
    try {
      rmSync(directory, { recursive: true, force: true });
    } catch {
      /* copie abandonnée, encore tenue par le programme des dossiers partagés : part avec le dossier de travail de la sauvegarde */
    }
  };
  const out: FolderBackup = { files: [], projects: [], current: () => true, dispose };
  try {
    let n = 0;
    for (const row of access.rows()) {
      requireWanted(access, control);
      const name = s.projects.get(row.project_id).name;
      const report: FolderBackupReport = { projectId: row.project_id, name, taken: false, message: null, missing: [] };
      out.projects.push(report);
      control?.onProject?.(name);
      const started = Date.now();
      const limit = started + BACKUP_FOLDER_LIMIT.ms - (spent.get(row.project_id) ?? 0);
      const ask = <N extends GestureName>(gesture: N, args: GestureArgs<N>): Promise<GestureResult<N>> => beforeLimit(limit, () => access.ask(row, gesture, args));
      const cause = await access.probe(row, false);
      if (blocksReading(cause)) {
        report.message = PROJECT_FOLDER_CAUSES[cause].message;
        continue;
      }
      const taken: FolderBackup['files'] = [];
      try {
        for (const file of trackedFiles(s, row.project_id)) {
          requireWanted(access, control);
          const place = access.placeOf(file.rel);
          if (place === null) continue;
          const from = { root: place.root, name: relative(place.root, place.path).split(sep).join('/') };
          const now = await ask('content', from);
          if (now === null) {
            report.missing.push(file.label);
            continue;
          }
          const kept = file.versions.find((v) => v.sha256 === now.sha256);
          const contents = keptContentsOf(s.db);
          const inStore = kept !== undefined && (keptSha(kept.rel) !== null || contents?.holds(kept.sha256) === true);
          // Abîmé dans l'Espace de travail, le contenu est apporté du dossier, qui l'a encore.
          if (inStore && contents?.find(kept.sha256)?.size === now.size && (await isWhole(contents, kept.sha256))) {
            await COPY_HOOKS.step?.('backup', place.path);
            taken.push({ rel: file.rel, kept: kept.sha256, size: now.size, mtime: now.mtime });
            continue;
          }
          let abs = kept === undefined || inStore ? null : sharedDocumentPath(s.db, s.info.directory, kept.rel);
          if (abs !== null && statSync(abs, { throwIfNoEntry: false })?.size !== now.size) abs = null;
          let content = now;
          if (abs === null) {
            abs = join(directory, String(n++));
            const copied = await ask('bring', { from, target: abs, reread: false });
            if (copied === null) {
              report.missing.push(file.label);
              continue;
            }
            content = copied;
          }
          await COPY_HOOKS.step?.('backup', place.path);
          taken.push({ rel: file.rel, abs, size: content.size, mtime: content.mtime });
        }
        out.files.push(...taken);
        report.taken = true;
      } catch (e) {
        requireWanted(access, control);
        // Rien n'est pris de ce projet : la liste de ce qui y manquait n'aurait plus de sens.
        report.missing = [];
        // Le dossier est tombé pendant la copie : dit, et la sauvegarde se fait sans lui.
        report.message = explainCopy(e).message;
      } finally {
        spent.set(row.project_id, (spent.get(row.project_id) ?? 0) + Date.now() - started);
      }
    }
    return out;
  } catch (e) {
    out.dispose();
    throw e;
  }
}

/** Relevés refaits si des documents changent pendant qu'on les lit. */
const ATTEMPTS = 3;

/**
 * Fichiers des dossiers, tels que la base les décrit **au moment où cette promesse aboutit** : l'appelant prend aussitôt l'instantané de la
 * base. Sans cela, une version enregistrée pendant un relevé lent serait dans la base, avec une copie de travail plus ancienne qu'elle.
 */
export async function settledBackup(access: FolderAccess): Promise<FolderBackup> {
  // Pris une fois : une autre sauvegarde peut commencer pendant que celle-ci, annulée, attend encore un dossier muet.
  const control = backupControlOf(access.s.db);
  const spent = new Map<string, number>();
  for (let attempt = 1; ; attempt++) {
    const before = access.backupMarks();
    const out = await collectBackup(access, control, spent);
    try {
      // Une opération en plusieurs étapes tient la base : aucun instantané n'est possible avant sa fin.
      while (!access.s.isClosed && !control?.signal?.aborted && access.s.inBatch) await new Promise((done) => setTimeout(done, 100));
      requireWanted(access, control);
      const now = access.backupMarks();
      const changed = [...now].filter(([id, mark]) => before.get(id) !== mark).map(([id]) => id);
      const left = [...before.keys()].filter((id) => !now.has(id));
      const current = () => sameMarks(access.backupMarks(), now);
      if (changed.length + left.length === 0) return { ...out, current };
      if (attempt >= ATTEMPTS) return { ...without(access, out, new Set([...changed, ...left]), now), current };
    } catch (e) {
      out.dispose();
      throw e;
    }
    out.dispose();
  }
}

const sameMarks = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean => a.size === b.size && [...a].every(([id, mark]) => b.get(id) === mark);

/** Des documents changent sans cesse : la sauvegarde se fait sans les fichiers de ces projets, qui sont nommés. */
function without(access: FolderAccess, out: FolderBackup, projects: ReadonlySet<string>, now: ReadonlyMap<string, string>): FolderBackup {
  const rels = new Set(trackedOf(access, projects));
  const message = 'Ses documents changeaient pendant la sauvegarde. Refaites une sauvegarde quand ils ne changent plus.';
  return {
    files: out.files.filter((f) => !rels.has(f.rel)),
    projects: [
      ...out.projects.filter((p) => !projects.has(p.projectId)),
      ...[...projects].filter((id) => now.has(id)).map((id) => ({ projectId: id, name: access.s.projects.get(id).name, taken: false, message, missing: [] })),
    ],
    current: out.current,
    dispose: out.dispose,
  };
}

const trackedOf = (access: FolderAccess, projects: ReadonlySet<string>): string[] => [...projects].flatMap((id) => trackedFiles(access.s, id).map((f) => f.rel));
