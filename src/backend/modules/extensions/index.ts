/**
 * Module backend « extensions » — responsable : chantier N — Extensions exécutables (UC-38 ; reprise du chantier I).
 * Migrations : identifiants `extensions.NNNN_nom`. Méthodes d'API : `extensions.*` (contrat : src/core/contracts/api/extensions.ts).
 * Extensions déclaratives (méthodes, modèles documentaires) : inspection sans écriture puis installation confirmée par
 * les API existantes (`studio.readPack` / `studio.importPack`, `documents.importTemplate`). Extensions à code (lot X2) :
 * signature, accord explicite des permissions, exécution par l'hôte isolé seulement (`host-port.ts`), courtier en
 * lecture seule (`broker.ts`).
 */
import type { ExtensionsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { extensionsMigrations } from './migrations';
import { codeRuleFor } from './code-rule';
import { ExtensionService } from './service';
import { closeStaleRuns } from './service-support';
import { attachExtensionScheduler } from './scheduler';
import type { WorkspaceSession } from '../../workspace/session';

const service = (ctx: ModuleContext) => {
  const s = ctx.requireSession();
  return s.service('extensions', (x) => new ExtensionService(ctx.app, x));
};

/**
 * D-379 (DATA-N07) : effacement définitif d'un projet. Les accords limités à ce projet et les traces d'appels qui le visent
 * le nomment (portée, cible) : retirés (protections d'ajout seul levées par l'effacement, dans sa transaction).
 */
function purgeExtensionProject(s: WorkspaceSession, projectId: string): number {
  const grants = s.db.all<{ id: string }>('SELECT id FROM extension_grants WHERE instr(scope, ?) > 0', projectId).map((g) => g.id);
  let n = 0;
  for (const id of grants) {
    n += s.db.run('DELETE FROM extension_schedule_state WHERE grant_id = ?', id).changes;
    n += s.db.run('DELETE FROM extension_grants WHERE id = ?', id).changes;
  }
  n += s.db.run('DELETE FROM extension_calls WHERE instr(target, ?) > 0 OR instr(message, ?) > 0', projectId, projectId).changes;
  return n;
}

export const extensionsModule: BackendModule = {
  purgeProjectData: (session, projectId) => purgeExtensionProject(session, projectId),
  id: 'extensions',
  /** Exécution en cours, planifiée ou non (celles d'une session précédente sont closes dès l'ouverture, `closeStaleRuns`). */
  keepsWorkspaceOpen: (session) => session.db.get("SELECT 1 AS live FROM extension_runs WHERE outcome = 'running' LIMIT 1") !== undefined,
  migrations: extensionsMigrations,
  /**
   * Réplication (EC-46, D3-1, D3-2, R-48) : tables propres au poste (`stationTables` : lignes jamais copiées vers le point
   * ni vers un poste qui rejoint) ; aucune méthode `extensions.*` n'est captée.
   * - Accords et état des planifications (mission 4, MC10-N-4, choix réversible de la coordination) : leur trace reste
   *   dans l'historique commun (limite MC11-N-3) ; déclencheur « aucune suppression » retiré par
   *   `extensions.0006_station_data`. Défense en plus : un accord d'un autre nœud (sauvegarde restaurée ailleurs) reste
   *   inerte (`station.ts`).
   * - Exécutions et journal des appels (R-48, LIV-20261006-1610-N, choix réversible de N) : faits sur ce poste, avec ses
   *   accords ; le journal des appels porte des cibles (identifiants d'objets) et des messages de refus tirés de
   *   projets, qu'une portée « espace » enverrait à tous les postes en réplication partielle (les lignes d'exécution,
   *   elles, n'en portent pas ; le compte rendu R-36 est calculé depuis les propositions). Déclencheurs « aucune
   *   suppression » retirés par `extensions.0007_station_runs` ; le journal reste non modifiable
   *   (`extension_calls_no_update`) et aucun code ne supprime une exécution ni un appel hors du retrait générique
   *   (essais de `extensions-station.test.ts`).
   */
  replication: { stationTables: ['extension_grants', 'extension_schedule_state', 'extension_runs', 'extension_calls'], uncapturedMethods: ['extensions.*'] },
  /** Portées (R-48, lot L0 de K) : registre, versions, contributions et politique valent pour tout l'espace. */
  tableScopes: {
    extensions: { kind: 'workspace' },
    extension_versions: { kind: 'workspace' },
    extension_contributions: { kind: 'workspace' },
    extension_policy: { kind: 'workspace' },
  },
  onSessionOpen: (session) => {
    closeStaleRuns(session);
  },
  createHandlers: (ctx): Handlers<keyof ExtensionsApi & string> => {
    // Exécutions planifiées (mission 3) : échéances vérifiées pendant que l'application est ouverte.
    attachExtensionScheduler(ctx.app);
    return {
    'extensions.inspect': (p) => service(ctx).inspect(p.path),
    'extensions.install': (p) => service(ctx).install(p),
    'extensions.list': (p) => service(ctx).list(p?.includeUninstalled ?? true),
    'extensions.get': (p) => service(ctx).get(p.id),
    'extensions.disable': (p) => service(ctx).disable(p.id, p.reason),
    'extensions.enable': (p) => service(ctx).enable(p.id),
    'extensions.uninstall': (p) => service(ctx).uninstall(p.id, p.reason),
    'extensions.origins': () => service(ctx).origins(),
    'extensions.create': (p) => service(ctx).create(p),
    'extensions.grant': (p) => service(ctx).grant(p.id, p.grant),
    'extensions.revoke': (p) => service(ctx).revoke(p.id, p.grantId, p.reason),
    'extensions.run': (p) => service(ctx).run(p.id, p.input),
    'extensions.stop': (p) => service(ctx).stop(p.id),
    'extensions.activity': (p) => service(ctx).activity(p.id, p.limit),
    'extensions.policy': () => service(ctx).policy(),
    'extensions.setPolicy': (p) => service(ctx).setPolicy(p),
    // Sans espace ouvert, l'état de l'isolation reste consultable.
    'extensions.isolation': () => ctx.app.currentSession ? service(ctx).isolation() : isolationWithoutSession(ctx),
    'extensions.panels': (p) => service(ctx).panels(p.placement, p.projectId ?? null),
    'extensions.panelAction': (p) => service(ctx).panelAction(p),
    };
  },
};

function isolationWithoutSession(ctx: ModuleContext) {
  return codeRuleFor(ctx.app).status;
}
