/**
 * Module backend « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Migrations : identifiants `imports.NNNN_nom`. Méthodes d'API : `imports.*` (contrat : src/core/contracts/api/imports.ts).
 * Aperçu sans écriture, exécution confirmée dans une transaction par les services du noyau, lots d'import tracés.
 */
import type { ImportsApi } from '../../../core/contracts/api';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { importsMigrations } from './migrations';
import { ImportService } from './service';
import { BoardImportService } from './board';
import { accessStatus } from './access';
import { odbStatus } from './odb';
import { PosError } from '../../../core/contracts/errors';
import { SavedMappingService } from './mappings';
import { configureMppReplacement } from './mpp';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const service = (s: WorkspaceSession, active: () => WorkspaceSession) => s.service('imports', (x) => new ImportService(x, () => {
  if (active() !== s) throw new PosError('CONFLICT', 'L’Espace de travail actif a changé pendant la lecture ; relancez l’aperçu.');
}));

export const importsModule: BackendModule = {
  id: 'imports',
  /** Suppression définitive (D-326) : lignes d'un rapport d'import qui ont créé ou modifié un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'import_rows', 'item_id', itemIds)),
  migrations: importsMigrations,
  createHandlers: (ctx): Handlers<keyof ImportsApi & string> => {
    const mappings = () => ctx.requireSession().service('imports.mappings', (x) => new SavedMappingService(x));
    const svc = () => service(ctx.requireSession(), ctx.requireSession);
    const board = () => ctx.requireSession().service('imports.board', (x) => new BoardImportService(x));
    // MPXJ de remplacement déposé par la personne (LGPL-2.1 § 6, D-341) : dossier des réglages du poste.
    configureMppReplacement(ctx.app.opts?.settingsDir ?? null);
    return {
      'imports.accessStatus': (p) => accessStatus(p?.refresh ?? false),
      'imports.odbStatus': (p) => odbStatus(p?.refresh ?? false),
      'imports.preview': (p) => svc().preview(p),
      'imports.execute': (p) => svc().execute(p),
      'imports.list': (p) => svc().listShown(p.projectId),
      'imports.get': (p) => svc().get(p.id),
      'imports.revert': (p) => svc().revert(p.id, p.reason, p),
      'imports.exportReport': (p) => svc().exportReport(() => ctx.app.call('imports.get', { id: p.id }), p.targetPath, p.overwrite),
      'imports.scanDocuments': (p) => svc().scanDocuments(p),
      'imports.recordDocuments': (p) => svc().recordDocuments(p),
      'imports.mappings.list': (p) => mappings().list(p.projectId, p.typeKey),
      'imports.mappings.save': (p) => mappings().save(p),
      'imports.mappings.delete': (p) => mappings().delete(p.projectId, p.id),
      'imports.previewBoard': (p) => board().previewBoard(p),
      'imports.executeBoard': (p) => board().executeBoard(p),
    };
  },
  replication: {
    // Le fichier source ne quitte jamais le poste importateur : son dossier est propre au poste et `stored_path` est mis à
    // NULL dans le fichier de projet (la ligne du lot voyage, sans désigner de fichier absent).
    stationFileDirs: ['imports'],
    stationColumns: [{ table: 'import_batches', column: 'stored_path' }],
  },
  /** Portées des tables : les lignes d'un projet voyagent avec lui. */
  tableScopes: {
    import_batches: { kind: 'project', project: { column: 'project_id' } },
    import_mappings: { kind: 'project', project: { column: 'project_id' } },
    import_rows: { kind: 'project', project: { column: 'batch_id', via: [{ table: 'import_batches', key: 'id', column: 'project_id' }] } },
  },
};
