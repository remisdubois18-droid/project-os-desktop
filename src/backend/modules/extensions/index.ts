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
import { NO_HOST_STATUS, extensionHostFor } from './host-port';
import { ExtensionService, closeStaleRuns } from './service';
import { attachExtensionScheduler } from './scheduler';

const service = (ctx: ModuleContext) => {
  const s = ctx.requireSession();
  return s.service('extensions', (x) => new ExtensionService(ctx.app, x));
};

export const extensionsModule: BackendModule = {
  id: 'extensions',
  migrations: extensionsMigrations,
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
  return extensionHostFor(ctx.app)?.status() ?? NO_HOST_STATUS;
}
