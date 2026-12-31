/**
 * Port du module `backup` pour les autres modules (contrat : `src/core/backup/port.ts`, D-469) : copie de sécurité avant un effacement à
 * l'échéance (FDP-09), export chiffré d'un document lisible (FDP-08). Réutilise l'archive, l'enveloppe POSENC et le suivi des opérations.
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION } from '../../../core/backup/format';
import { SAFETY_COPY_PREFIX, safetyCopyDate, type BackupPort } from '../../../core/backup/port';
import { PosError } from '../../../core/contracts/errors';
import { prepareExportTarget } from '../../util/export-target';
import { isWithinDirectory } from '../../util/paths';
import { stationKeyOf } from '../../workspace/keys';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';
import { createArchive } from './archive';
import { decryptPayload, peekPosencHeader } from './crypto';
import { writePosencExport } from './export';
import type { OperationTracker } from './operation';

/** Un export lisible tient en mémoire : au-delà, le fichier n'en est pas un (l'export des données d'un espace, par exemple). */
const READABLE_MAX_BYTES = 256 * 1024 * 1024;

export function backupPort(ctx: ModuleContext, s: WorkspaceSession, ops: OperationTracker, autoKey: (workspaceId: string) => { password: string; keyId: string } | null): BackupPort {
  const dir = join(s.info.directory, ...AUTO_BACKUP_DIR.split('/'));
  const inside = () => isWithinDirectory(s.info.directory, dir, { strict: true });
  const copies = () =>
    !existsSync(dir) || !inside()
      ? []
      : readdirSync(dir)
          .flatMap((fileName) => {
            const at = safetyCopyDate(fileName);
            return at === null ? [] : [{ fileName, at }];
          })
          .sort((a, b) => b.at.localeCompare(a.at));

  return {
    safetyCopy: () =>
      ops.run('create', 'Copie de sécurité avant effacement', async (ctl) => {
        if (!ctx.secrets.available()) {
          throw new PosError('VALIDATION', 'La copie de sécurité demande un coffre chiffré, et aucun n’est utilisable sur ce poste : ouvrez « Protection et mots de passe » pour en créer un. Rien n’a été effacé.', { vaultRequired: true, vaultMissing: true });
        }
        const encryption = autoKey(s.info.id);
        if (encryption === null) throw new PosError('VALIDATION', 'Le coffre du poste a refusé de garder la clé de la copie de sécurité : la copie n’a pas été faite, rien n’a été effacé.', { vaultRequired: true });
        mkdirSync(dir, { recursive: true });
        if (!inside()) throw new PosError('VALIDATION', 'Le dossier des sauvegardes de sécurité mène hors de l’Espace de travail (lien ou jonction) : la copie n’a pas été faite, rien n’a été effacé.');
        const now = new Date(s.now());
        const fileName = `${SAFETY_COPY_PREFIX}${now.toISOString().replace(/[:.]/g, '-')}.${BACKUP_EXTENSION}`;
        await createArchive(
          {
            db: s.db,
            directory: s.info.directory,
            destination: join(dir, fileName),
            appVersion: s.appVersion,
            createdBy: null,
            // Motif connu de toutes les versions : un motif nouveau rendrait la copie illisible pour une application plus ancienne.
            reason: 'manual',
            now,
            encryption,
            workspaceKey: stationKeyOf(ctx.app.keys, s.info.directory),
          },
          ctl,
        );
        return { fileName };
      }),

    safetyCopies: copies,

    pruneSafetyCopies(before) {
      let removed = 0;
      for (const c of copies()) {
        if (c.at >= before) continue;
        const path = join(dir, c.fileName);
        try {
          const st = lstatSync(path);
          // Lien, dossier ou copie protégée par la personne (lecture seule) : laissés, comme les copies d'avant mise à jour.
          if (!st.isFile() || (st.mode & 0o200) === 0) continue;
          unlinkSync(path);
          removed += 1;
        } catch {
          /* retenue par un autre logiciel : retirée au passage suivant */
        }
      }
      return removed;
    },

    discardSafetyCopy(fileName) {
      if (safetyCopyDate(fileName) === null || !inside()) return;
      try {
        unlinkSync(join(dir, fileName));
      } catch {
        /* déjà partie, ou retenue : retirée avec les vieilles copies */
      }
    },

    encryptedExport: (input, content) =>
      ops.run('export', input.phase, async () => {
        const target = prepareExportTarget(input.destination, { workspaceDir: s.info.directory, overwrite: input.overwrite, what: input.what, example: input.example });
        const written = await writePosencExport(target, 'export', input.password, 'Impossible d’écrire le fichier à l’emplacement choisi.', async (emit) => {
          emit(await content());
        });
        return { path: written.path, replaced: written.replaced };
      }),

    async readEncryptedExport(path, password) {
      const file = resolve(path);
      const notOne = () => new PosError('VALIDATION', 'Ce fichier n’est pas un export chiffré de Project OS.', { path: file });
      if (!existsSync(file)) throw new PosError('NOT_FOUND', `Fichier introuvable : ${file}`, { path: file });
      const header = peekPosencHeader(file);
      if (header?.kind === 'audit-csv' || (header?.kind === 'export' && lstatSync(file).size > READABLE_MAX_BYTES)) {
        throw new PosError('VALIDATION', 'Cet export ne se lit pas ici : ouvrez-le dans « Sauvegarde et restauration », « Ouvrir un export chiffré ».', { path: file });
      }
      if (header?.kind !== 'export') throw notOne();
      const { plain } = await decryptPayload(file, { password });
      return plain.toString('utf8');
    },
  };
}
