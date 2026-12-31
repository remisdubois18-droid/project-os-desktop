/**
 * Module backend « suppliers » (D-786 à D-788 ; UC-18, UC-21) : l'annuaire des fournisseurs, commun à tous les projets. Migrations :
 * `suppliers.NNNN_nom`. Méthodes d'API : `suppliers.*` (contrat : src/core/contracts/api/suppliers.ts).
 *
 * Hors du fichier d'un projet : une fiche n'est pas à lui. Dans une équipe, elle s'échange avec tous ses membres (`TEAM_TABLES`).
 */
import type { SuppliersApi } from '../../../core/contracts/api';
import { supplierTeller } from '../../../core/suppliers/history';
import { readSharedHistory } from '../../util/shared-history';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { suppliersMigrations } from './migrations';
import { SuppliersService } from './service';

const serviceOf = (session: WorkspaceSession): SuppliersService => session.service('suppliers', (s) => new SuppliersService(s));

function createSuppliersHandlers(ctx: ModuleContext): Handlers<keyof SuppliersApi & string> {
  const svc = () => serviceOf(ctx.requireSession());
  return {
    'suppliers.history': () => readSharedHistory(ctx.requireSession(), ['suppliers_cards'], ['supplier'], supplierTeller),
    'suppliers.list': () => svc().list(),
    'suppliers.changes': () => svc().changes(),
    'suppliers.changesSeen': ({ to }) => {
      svc().news.markSeen(to);
      return { ok: true };
    },
    'suppliers.add': (p) => svc().add(p),
    'suppliers.update': (p) => svc().update(p),
    'suppliers.addNames': (p) => svc().addNames(p.names),
    'suppliers.attachName': (p) => svc().attachName(p.id, p.name),
    'suppliers.merge': (p) => svc().merge(p),
    'suppliers.remove': (p) => svc().remove(p.id, p.rev),
  };
}

export const suppliersModule: BackendModule = {
  id: 'suppliers',
  migrations: suppliersMigrations,
  onWorkspaceReady: (session) => serviceOf(session).news.start(),
  createHandlers: createSuppliersHandlers,
  tableScopes: { suppliers_cards: { kind: 'workspace' } },
};
