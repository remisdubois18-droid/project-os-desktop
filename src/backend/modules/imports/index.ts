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
import type { GuestPort } from './reads';
import { accessStatus } from './access';
import { odbStatus } from './odb';
import { PosError } from '../../../core/contracts/errors';
import { SavedMappingService } from './mappings';
import { configureMppReplacement } from './mpp';
import { createHash, randomBytes } from 'node:crypto';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const service = (s: WorkspaceSession, active: () => WorkspaceSession, guests: GuestPort) => s.service('imports', (x) => new ImportService(x, () => {
  if (active() !== s) throw new PosError('CONFLICT', 'L’espace actif a changé pendant la lecture ; relancez l’aperçu.');
}, guests));

/** Sel des sondes du processus (SEC-4A) : un identifiant de sonde ne se déduit pas de l'identifiant demandé hors du poste. */
const PROBE_SALT = randomBytes(16).toString('hex');

/** Identifiant de sonde d'un lot (forme d'un identifiant de l'application, UUID v7), stable pendant le processus. */
function probeId(id: string): string {
  const h = createHash('sha256').update(`${PROBE_SALT}:${id}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-7${h.slice(13, 16)}-${((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const importsModule: BackendModule = {
  id: 'imports',
  /** Suppression définitive (D-326) : lignes d'un rapport d'import qui ont créé ou modifié un élément effacé. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'import_rows', 'item_id', itemIds)),
  migrations: importsMigrations,
  createHandlers: (ctx): Handlers<keyof ImportsApi & string> => {
    // Port des invitations du poste (module des réunions), comme le portefeuille : règle « projet listé » (SEC-2f).
    const guests = (): GuestPort => ctx.app.modules.find((m) => m.meetingGuests)?.meetingGuests ?? null;
    const mappings = () => ctx.requireSession().service('imports.mappings', (x) => new SavedMappingService(x));
    const svc = () => service(ctx.requireSession(), ctx.requireSession, guests());
    // MPXJ de remplacement déposé par la personne (LGPL-2.1 § 6, D-341) : dossier des réglages du poste.
    configureMppReplacement(ctx.app.opts?.settingsDir ?? null);
    /**
     * SEC-4A : réponse d'un identifiant de lot inconnu pour le compte de l'appel, relevée par l'API elle-même — même appel
     * (mêmes paramètres) sur un identifiant de sonde qui ne désigne aucun lot : refus du contrôle d'accès (neutre), refus
     * de la destination d'un export, ou « introuvable » du module. Aucun texte du module des droits n'est recopié ici.
     * L'identifiant de sonde ne sort jamais : remplacé par l'identifiant demandé. Sonde stable pour un même lot (le refus
     * tracé d'un identifiant inconnu répété n'est inscrit qu'une fois ; celui d'un lot caché répété, de même).
     */
    const asUnknown = async (s: ImportService, id: string, call: (probe: string) => Promise<unknown>): Promise<never> => {
      const probe = probeId(id);
      const refusal = await call(probe).then(
        () => null,
        (e: unknown) => e,
      );
      if (refusal === null || (refusal instanceof PosError && refusal.code === 'NOT_FOUND' && refusal.message === s.unknownBatch(probe).message)) throw s.unknownBatch(id);
      if (!(refusal instanceof PosError)) throw refusal;
      const swap = (text: string) => text.replaceAll(probe, id);
      throw new PosError(refusal.code, swap(refusal.message), refusal.details === undefined ? undefined : JSON.parse(swap(JSON.stringify(refusal.details))));
    };
    return {
      'imports.accessStatus': (p) => accessStatus(p?.refresh ?? false),
      'imports.odbStatus': (p) => odbStatus(p?.refresh ?? false),
      'imports.preview': (p) => svc().preview(p),
      'imports.execute': (p) => svc().execute(p),
      'imports.apply': (p) => svc().apply(p),
      // SEC-4A (Q1, D-267) : un lot n'est montré qu'à un compte qui lit tout le projet (`listShown`, `hidden`). Un lot caché
      // répond comme un identifiant inconnu pour ce même compte (`asUnknown`).
      'imports.list': (p) => svc().listShown(p.projectId),
      'imports.get': async (p) => {
        const s = svc();
        if (s.hidden(p.id)) return asUnknown(s, p.id, (probe) => ctx.app.call('imports.get', { id: probe }));
        return s.get(p.id);
      },
      'imports.revert': (p) => svc().revert(p.id, p.reason),
      // SEC-4A (R1) : détail lu par l'appel filtré, jamais par la lecture interne du module. Lot caché : la réponse de
      // l'export d'un identifiant inconnu (décision d'accès de l'export, destination, puis lecture), pas celle de la lecture.
      'imports.exportReport': async (p) => {
        const s = svc();
        if (s.hidden(p.id)) return asUnknown(s, p.id, (probe) => ctx.app.call('imports.exportReport', { ...p, id: probe }));
        return s.exportReport(() => ctx.app.call('imports.get', { id: p.id }), p.targetPath, p.overwrite);
      },
      'imports.scanDocuments': (p) => svc().scanDocuments(p),
      'imports.recordDocuments': (p) => svc().recordDocuments(p),
      'imports.mappings.list': (p) => mappings().list(p.projectId, p.typeKey),
      'imports.mappings.save': (p) => mappings().save(p),
      'imports.mappings.delete': (p) => mappings().delete(p.projectId, p.id),
    };
  },
  /**
   * Réplication (REP-IMP, UC-06, UC-42) : seule la capture est déclarée, aucune table (la concordance des lots ne peut pas
   * porter sur `stored_path`, propre au poste importateur). `imports.execute` (chemin du poste) se journalise sous
   * `imports.apply` (plan converti) ; `imports.revert` est rejouée partout. Restent locales, comme avant : les
   * correspondances enregistrées et l'enregistrement d'un import de documents (dossier du poste).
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
