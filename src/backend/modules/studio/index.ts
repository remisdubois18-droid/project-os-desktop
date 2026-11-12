/**
 * Module backend « studio » — responsable : Chantier B — Studio de méthodes (UC-07 à UC-13).
 * Migrations : identifiants `studio.NNNN_nom` (aucune : les brouillons et versions sont gérés
 * par le noyau). Méthodes d'API : `studio.*` (contrat : src/core/contracts/api/studio.ts).
 */
import type { StudioApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';
import { exportPack, importPack, readPack } from './packs';

export const studioModule: BackendModule = {
  id: 'studio',
  migrations: [],
  createHandlers: (ctx): Handlers<keyof StudioApi & string> => ({
    'studio.exportPack': (p) => exportPack(ctx.requireSession(), ctx.app.info().name, p, ctx.secrets),
    'studio.readPack': (p) => readPack(ctx.requireSession(), p.path, ctx.secrets),
    'studio.importPack': (p) => importPack(ctx.requireSession(), p, ctx.secrets),
  }),
};
