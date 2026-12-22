/**
 * Fichiers des dossiers de projet pour une sauvegarde (D-485). Ils y entrent sous le chemin qu'ils auraient dans l'Espace de travail :
 * une restauration les y remet, sans rien écrire dans un dossier de projet.
 *
 * Un fichier identique à une version déjà gardée est pris dans l'Espace de travail ; seul un fichier modifié est recopié, d'abord dans
 * un dossier privé du poste : un serveur qui se coupe au milieu ne fait pas échouer la sauvegarde.
 */
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROJECT_FOLDER_CAUSES } from '../../../core/contracts/project-folder';
import { sharedDocumentPath } from '../../workspace/integrity';
import type { FolderBackup, FolderBackupReport } from '../../workspace/project-folders';
import { blocksReading, type FolderAccess } from './access';
import { contentOf, copyToNew, explainCopy } from './files-io';
import { trackedFiles } from './tracked';

export async function collectBackup(access: FolderAccess): Promise<FolderBackup> {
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
          const now = await contentOf(place.path);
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
            const copied = await copyToNew(place.path, abs);
            if (copied === null) {
              report.missing.push(file.label);
              continue;
            }
            content = copied;
          }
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
