/**
 * Fichiers des dossiers de projet pour une sauvegarde (D-485). Ils y entrent sous le chemin qu'ils auraient dans l'Espace de travail :
 * une restauration les y remet, sans rien écrire dans un dossier de projet.
 *
 * Un fichier identique à une version déjà gardée est pris dans l'Espace de travail ; seul un fichier modifié est recopié, d'abord dans
 * un dossier privé du poste : un serveur qui se coupe au milieu ne fait pas échouer la sauvegarde.
 */
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { PROJECT_FOLDER_CAUSES } from '../../../core/contracts/project-folder';
import { COPY_HOOKS, explainCopy } from '../../shared/files-io';
import { sharedDocumentPath } from '../../workspace/integrity';
import type { FolderBackup, FolderBackupReport } from '../../workspace/project-folders';
import { blocksReading, type FolderAccess } from './access';
import { trackedFiles } from './tracked';

async function collectBackup(access: FolderAccess): Promise<FolderBackup> {
  const { s } = access;
  const directory = mkdtempSync(join(tmpdir(), 'project-os-sauvegarde-'));
  const out: FolderBackup = { files: [], projects: [], dispose: () => rmSync(directory, { recursive: true, force: true }) };
  try {
    let n = 0;
    for (const row of access.rows()) {
      const name = s.projects.get(row.project_id).name;
      const report: FolderBackupReport = { projectId: row.project_id, name, taken: false, message: null, missing: [] };
      out.projects.push(report);
      const cause = await access.probe(row, false);
      if (blocksReading(cause)) {
        report.message = PROJECT_FOLDER_CAUSES[cause].message;
        continue;
      }
      const taken: FolderBackup['files'] = [];
      try {
        for (const file of trackedFiles(s, row.project_id)) {
          const place = access.placeOf(file.rel);
          if (place === null) continue;
          const from = { root: place.root, name: relative(place.root, place.path).split(sep).join('/') };
          const now = await access.ask(row, 'content', from);
          if (now === null) {
            report.missing.push(file.label);
            continue;
          }
          const kept = file.versions.find((v) => v.sha256 === now.sha256);
          let abs = kept === undefined ? null : sharedDocumentPath(s.db, s.info.directory, kept.rel);
          if (abs !== null && statSync(abs, { throwIfNoEntry: false })?.size !== now.size) abs = null;
          let content = now;
          if (abs === null) {
            abs = join(directory, String(n++));
            const copied = await access.ask(row, 'bring', { from, target: abs, reread: false });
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
        // Le dossier est tombé pendant la copie : dit, et la sauvegarde se fait sans lui.
        report.message = explainCopy(e).message;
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
  for (let attempt = 1; ; attempt++) {
    const before = access.backupMarks();
    const out = await collectBackup(access);
    try {
      // Une opération en plusieurs étapes tient la base : aucun instantané n'est possible avant sa fin.
      while (!access.s.isClosed && access.s.inBatch) await new Promise((done) => setTimeout(done, 100));
      access.requireOpen();
      const now = access.backupMarks();
      const changed = [...now].filter(([id, mark]) => before.get(id) !== mark).map(([id]) => id);
      const left = [...before.keys()].filter((id) => !now.has(id));
      if (changed.length + left.length === 0) return out;
      if (attempt >= ATTEMPTS) return without(access, out, new Set([...changed, ...left]), now);
    } catch (e) {
      out.dispose();
      throw e;
    }
    out.dispose();
  }
}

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
    dispose: out.dispose,
  };
}

const trackedOf = (access: FolderAccess, projects: ReadonlySet<string>): string[] => [...projects].flatMap((id) => trackedFiles(access.s, id).map((f) => f.rel));
