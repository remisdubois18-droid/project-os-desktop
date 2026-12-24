/** Où passent les échanges et où ils en sont : lots « dossier partagé » (D-534) puis « petit serveur » (D-541). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import type { Handlers, ModuleContext } from '../../types';
import { teamExchangeOf } from './exchange';
import { lookAtTeamPlace } from './place';

type TransportMethod = 'team.checkPlace' | 'team.exchange' | 'team.exchangeNow' | 'team.movePlace';

export function createTransportHandlers(ctx: ModuleContext): Partial<Handlers<TransportMethod & keyof TeamApi>> {
  const exchange = () => teamExchangeOf(ctx.requireSession(), ctx.app.settings);
  return {
    'team.checkPlace': async ({ folderPath }) => {
      try {
        const { teamId } = await lookAtTeamPlace(folderPath, ctx.requireSession().info.directory);
        return { state: teamId === null ? 'empty' : 'team', message: null };
      } catch (e) {
        if (!PosError.is(e) || e.code === 'WORKSPACE_NOT_OPEN') throw e;
        return { state: 'unusable', message: e.message };
      }
    },
    'team.exchange': () => exchange().view(),
    'team.exchangeNow': () => exchange().now(),
    'team.movePlace': ({ folderPath }) => exchange().move(folderPath),
  };
}
