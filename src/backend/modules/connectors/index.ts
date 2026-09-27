/**
 * Module backend « connectors » — responsable : Chantier J — Connecteurs vers des outils externes (UC-39).
 * Migrations : identifiants `connectors.NNNN_nom`. Méthodes d'API : `connectors.*` (contrat : src/core/contracts/api/connectors.ts).
 * Connexions par fichier (tableur d'échange CSV bidirectionnel, agenda ICS sortant), analyse sans écriture,
 * application confirmée dans une transaction par les services du noyau, fichier écrit en dernier, trace de chaque
 * synchronisation.
 */
import type { ConnectorsApi } from '../../../core/contracts/api';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { connectorsMigrations } from './migrations';
import { ConnectorService } from './service';

const service = (s: WorkspaceSession) => s.service('connectors', (x) => new ConnectorService(x));

export const connectorsModule: BackendModule = {
  id: 'connectors',
  migrations: connectorsMigrations,
  createHandlers: (ctx): Handlers<keyof ConnectorsApi & string> => ({
    'connectors.list': (p) => service(ctx.requireSession()).list(p ?? {}),
    'connectors.get': (p) => service(ctx.requireSession()).get(p.id),
    'connectors.inspect': (p) => service(ctx.requireSession()).inspect(p),
    'connectors.create': (p) => service(ctx.requireSession()).create(p),
    'connectors.update': (p) => service(ctx.requireSession()).update(p),
    'connectors.archive': (p) => service(ctx.requireSession()).archive(p),
    'connectors.analyse': (p) => service(ctx.requireSession()).analyse(p.id, p.choices ?? {}),
    'connectors.apply': (p) => service(ctx.requireSession()).apply(p),
    'connectors.syncs': (p) => service(ctx.requireSession()).syncs(p.connectionId),
    'connectors.getSync': (p) => service(ctx.requireSession()).getSync(p.id),
  }),
};
