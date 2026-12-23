/** Les décisions de conservation restent en base jusqu'à vérification de leur effet sur le disque. */
import { lstatSync, rmSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { PARTIAL_SUFFIX } from '../../util/files';
import { removeUnusedContent } from '../../workspace/kept-contents';
import { contentUse } from '../../workspace/stored-contents';
import type { WorkspaceSession } from '../../workspace/session';

type Pending = { recording_id: string; run_id: string | null; file_path: string; sha256: string; project_id: string };

/** Ne jamais suivre un chemin de base altéré, ni un lien qui mènerait hors du magasin audio. */
function audioPath(directory: string, filePath: string): string {
  const root = resolve(directory, 'files', 'recordings');
  const file = resolve(directory, filePath);
  const inside = relative(root, file);
  if (!inside || inside.startsWith(`..${sep}`) || inside === '..' || isAbsolute(inside)) throw new PosError('VALIDATION', 'Chemin de purge audio hors du dossier autorisé.');
  const parts = relative(resolve(directory), file).split(sep);
  let part = resolve(directory);
  // Le fichier final peut être un lien : rm retire le lien lui-même, sans suivre sa cible.
  for (const name of parts.slice(0, -1)) {
    part = resolve(part, name);
    try {
      if (lstatSync(part).isSymbolicLink()) throw new PosError('VALIDATION', 'Dossier de purge audio remplacé par un lien.');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') break;
      throw e;
    }
  }
  return file;
}

export function retryAudioPurges(s: WorkspaceSession): void {
  const pending = s.db.all<Pending>(`SELECT p.recording_id, p.run_id, r.file_path, r.sha256, r.project_id
    FROM recording_audio_purges p JOIN recordings r ON r.id = p.recording_id WHERE p.completed_at IS NULL ORDER BY p.requested_at, p.recording_id`);
  for (const row of pending) {
    let failure: string | null = null;
    let stillUsed = false;
    try {
      // En clair, d'avant D-500 ; son en cours d'enregistrement resté après son rangement ; puis le son gardé.
      const place = audioPath(s.info.directory, row.file_path);
      for (const path of [place, `${place}${PARTIAL_SUFFIX}`]) rmSync(path, { force: true });
      stillUsed = contentUse(s.db, row.sha256) !== 'free';
      if (removeUnusedContent(s.db, row.sha256) === 'left') failure = 'EBUSY';
    } catch (e) {
      // Le code suffit pour diagnostiquer ; aucun chemin personnel dans l'historique.
      failure = typeof (e as NodeJS.ErrnoException).code === 'string' ? (e as NodeJS.ErrnoException).code! : 'IO_ERROR';
    }
    s.tx(() => {
      s.db.run('UPDATE recording_audio_purges SET attempts = attempts + 1, last_error = ?, completed_at = ? WHERE recording_id = ?', failure, failure ? null : s.now(), row.recording_id);
      s.record({ projectId: row.project_id, entityKind: 'recording_retention', entityId: row.recording_id,
        action: failure ? 'purge_failed' : 'purged',
        data: { ref: 'Enregistrement', summary: failure
          ? `Suppression physique audio en attente (${failure}) ; nouvel essai à l’ouverture de l’Espace de travail ou à l’application d’une règle`
          : stillUsed
            ? 'Son retiré de cet enregistrement ; le même fichier sert encore ailleurs dans l’Espace de travail et y reste'
            : 'Fichier audio supprimé du poste (ou déjà absent) ; les sauvegardes déjà faites ne sont pas modifiées',
          recordingId: row.recording_id, runId: row.run_id, ...(failure ? { cause: failure } : {}) },
      });
      if (row.run_id) {
        // Actualiser le bilan seulement après confirmation physique, y compris après un arrêt entre disque et commit.
        const done = s.db.all<{ recording_id: string }>('SELECT recording_id FROM recording_audio_purges WHERE run_id = ? AND completed_at IS NOT NULL ORDER BY recording_id', row.run_id);
        s.db.run('UPDATE recording_retention_runs SET deleted_ids = ? WHERE id = ?', JSON.stringify(done.map((r) => r.recording_id)), row.run_id);
      }
    });
  }
}

export function audioPurgePending(s: WorkspaceSession, recordingId: string): boolean {
  return !!s.db.get('SELECT 1 FROM recording_audio_purges WHERE recording_id = ? AND completed_at IS NULL', recordingId);
}
