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
import { accessStatus } from './access';
import { odbStatus } from './odb';
import { PosError } from '../../../core/contracts/errors';
import { SavedMappingService } from './mappings';
import { configureMppReplacement } from './mpp';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const service = (s: WorkspaceSession, active: () => WorkspaceSession) => s.service('imports', (x) => new ImportService(x, () => {
  if (active() !== s) throw new PosError('CONFLICT', 'L’espace actif a changé pendant la lecture ; relancez l’aperçu.');
}));

export const importsModule: BackendModule = {
  id: 'imports',
  // D6 (D-479) : la rubrique reste au menu d'un projet qui a des imports, même outils avancés éteints.
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM import_batches WHERE project_id = ? LIMIT 1', projectId),
  /** Suppression définitive (D-326) : lignes d'un rapport d'import qui ont créé ou modifié un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'import_rows', 'item_id', itemIds)),
  migrations: importsMigrations,
  createHandlers: (ctx): Handlers<keyof ImportsApi & string> => {
    const mappings = () => ctx.requireSession().service('imports.mappings', (x) => new SavedMappingService(x));
    const svc = () => service(ctx.requireSession(), ctx.requireSession);
    // MPXJ de remplacement déposé par la personne (LGPL-2.1 § 6, D-341) : dossier des réglages du poste.
    configureMppReplacement(ctx.app.opts?.settingsDir ?? null);
    return {
      'imports.accessStatus': (p) => accessStatus(p?.refresh ?? false),
      'imports.odbStatus': (p) => odbStatus(p?.refresh ?? false),
      'imports.preview': (p) => svc().preview(p),
      'imports.execute': (p) => svc().execute(p),
      'imports.list': (p) => svc().listShown(p.projectId),
      'imports.get': (p) => svc().get(p.id),
      'imports.revert': (p) => svc().revert(p.id, p.reason),
      'imports.exportReport': (p) => svc().exportReport(() => ctx.app.call('imports.get', { id: p.id }), p.targetPath, p.overwrite),
      'imports.scanDocuments': (p) => svc().scanDocuments(p),
      'imports.recordDocuments': (p) => svc().recordDocuments(p),
      'imports.mappings.list': (p) => mappings().list(p.projectId, p.typeKey),
      'imports.mappings.save': (p) => mappings().save(p),
      'imports.mappings.delete': (p) => mappings().delete(p.projectId, p.id),
    };
  },
  /**
   * Déclaration de réplication (REP-IMP, UC-06, UC-42) gardée pour ses lecteurs locaux (fichier du projet, magasin, corbeille :
   * D-428) ; la capture et le rejeu entre postes sont retirés (D-428), `uncapturedMethods` n'a plus d'effet. `stationFileDirs` :
   * dossiers propres au poste.
   */
  replication: {
    uncapturedMethods: ['imports.mappings.*', 'imports.recordDocuments'],
    // REP-IMP-4 (I) : le fichier source ne quitte jamais le poste importateur (décision 4 de REP-IMP-2), qu'il soit d'un lot
    // fait avant ou après l'inscription : le dossier est propre au poste et `stored_path` est remis à NULL dans l'état
    // initial, l'espace rejoint et l'état réduit servi (la ligne du lot voyage, sans désigner de fichier absent).
    stationFileDirs: ['imports'],
    stationColumns: [{ table: 'import_batches', column: 'stored_path' }],
  },
  /** Portées des tables (R-48 ; proposées par K au lot L0) : sans effet sur la capture (aucune réplication déclarée). */
  tableScopes: {
    import_batches: { kind: 'project', project: { column: 'project_id' } },
    import_mappings: { kind: 'project', project: { column: 'project_id' } },
    import_rows: { kind: 'project', project: { column: 'batch_id', via: [{ table: 'import_batches', key: 'id', column: 'project_id' }] } },
  },
};
