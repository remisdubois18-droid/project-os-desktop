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
import { pruneSchedulePlaces } from './schedule-places';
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
   * Accords, planifications, exécutions et journal des appels sont propres au poste : jamais dans un fichier de projet, ni échangés dans
   * une équipe. Un accord porte le poste où il a été donné (`node`, `station.ts`) et n'a d'effet que là.
   */
  replication: { stationTables: ['extension_grants', 'extension_schedule_state', 'extension_runs', 'extension_calls'] },
  /** Portées : registre, versions, contributions et politique valent pour tout l'espace. */
  tableScopes: {
    extensions: { kind: 'workspace' },
    extension_versions: { kind: 'workspace' },
    extension_contributions: { kind: 'workspace' },
    extension_policy: { kind: 'workspace' },
  },
  onSessionOpen: (session) => {
    closeStaleRuns(session);
  },
  onWorkspaceReady: (session, ctx) => {
    // Un accord de planification retiré ou absent de la base ne garde aucun lien de ce poste hors base (D-1476).
    const live = new Set(
      session.db
        .all<{ id: string }>("SELECT id FROM extension_grants WHERE permission = 'schedule' AND revoked_at IS NULL")
        .map((r) => r.id),
    );
    pruneSchedulePlaces(ctx.app.settings, session.info.id, live);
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
