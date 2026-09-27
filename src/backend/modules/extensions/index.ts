/**
 * Module backend « extensions » — responsable : Chantier I — Extensions déclaratives (UC-38).
 * Migrations : identifiants `extensions.NNNN_nom`. Méthodes d'API : `extensions.*` (contrat : src/core/contracts/api/extensions.ts).
 * Contenu seulement (méthodes, modèles documentaires), jamais de code ; inspection sans écriture puis installation
 * confirmée par les API existantes (`studio.readPack` / `studio.importPack`, `documents.importTemplate`).
 */
import type { ExtensionsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { extensionsMigrations } from './migrations';
import { ExtensionService } from './service';

const service = (ctx: ModuleContext) => {
  const s = ctx.requireSession();
  return s.service('extensions', (x) => new ExtensionService(ctx.app, x));
};

export const extensionsModule: BackendModule = {
  id: 'extensions',
  migrations: extensionsMigrations,
  createHandlers: (ctx): Handlers<keyof ExtensionsApi & string> => ({
    'extensions.inspect': (p) => service(ctx).inspect(p.path),
    'extensions.install': (p) => service(ctx).install(p),
    'extensions.list': (p) => service(ctx).list(p?.includeUninstalled ?? true),
    'extensions.get': (p) => service(ctx).get(p.id),
    'extensions.disable': (p) => service(ctx).disable(p.id, p.reason),
    'extensions.enable': (p) => service(ctx).enable(p.id),
    'extensions.uninstall': (p) => service(ctx).uninstall(p.id, p.reason),
    'extensions.origins': () => service(ctx).origins(),
    'extensions.create': (p) => service(ctx).create(p),
  }),
};
