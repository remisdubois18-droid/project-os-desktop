/** Gestionnaires du renvoi vers l'outil (D-589), réunis dans `connectors/index.ts`. */
import type { ConnectorsRenvoiResults } from '../../../../core/contracts/api/connectors-renvoi';
import type { Handlers, ModuleContext } from '../../types';
import { WritebackService } from './service';

export function writebackHandlers(ctx: ModuleContext): Handlers<keyof ConnectorsRenvoiResults> {
  const svc = () => ctx.requireSession().service('connectors.writeback', (s) => new WritebackService(s, ctx.secrets));
  return {
    'connectors.writebackGet': (p) => svc().settings(p.id),
    'connectors.writebackOptions': (p) => svc().options(p.id),
    'connectors.writebackSet': (p) => svc().save(p),
    'connectors.writebackPrepare': (p) => svc().prepare(p.id, p.choices ?? {}),
    'connectors.writebackApply': (p) => svc().apply(p),
    'connectors.writebackSends': (p) => svc().sends(p.id),
  };
}
