/** Où passent les échanges et où ils en sont : lots « dossier partagé » (D-534) puis « petit serveur » (D-541). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import type { Handlers, ModuleContext } from '../../types';
import { teamPort } from '../members/ports';
import { teamExchangeOf } from './exchange';
import { lookAtTeamPlace } from './place';
import { addressOf, isServerPlace, lookAtServer, placeText } from './places';
import { teamServerRefusal } from './server/causes';

const CHECK_MS = 30_000;
type TransportMethod = 'team.checkPlace' | 'team.exchange' | 'team.exchangeNow' | 'team.movePlace';

export function createTransportHandlers(ctx: ModuleContext): Partial<Handlers<TransportMethod & keyof TeamApi>> {
  const exchange = () => teamExchangeOf(ctx.requireSession(), ctx.app.settings);
  return {
    'team.checkPlace': async (p) => {
      try {
        const place = placeText(p);
        const isServer = isServerPlace(place);
        // Dossier marqué d'ici par une création arrêtée en route : elle s'y reprend, et personne n'y échange encore.
        const unfinished = isServer ? null : teamPort(ctx.requireSession(), 'places').unfinished(place);
        const { teamId } = isServer ? await lookAtServer(addressOf(place), AbortSignal.timeout(CHECK_MS)) : await lookAtTeamPlace(place, ctx.requireSession().info.directory);
        if (isServer && teamId === null && addressOf(place).code === null) throw teamServerRefusal('codeNeeded');
        return { state: teamId === null || teamId === unfinished ? 'empty' : 'team', message: null };
      } catch (e) {
        if (!PosError.is(e) || e.code === 'WORKSPACE_NOT_OPEN') throw e;
        return { state: 'unusable', message: e.message };
      }
    },
    'team.exchange': () => exchange().view(),
    'team.exchangeNow': () => exchange().now(),
    'team.movePlace': (p) => exchange().move(placeText(p)),
  };
}
