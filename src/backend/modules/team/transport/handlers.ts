/** Où passent les échanges et où ils en sont : lots « dossier partagé » (D-534) puis « petit serveur » (D-541). */
import type { TeamApi, TeamExchangeView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import type { Handlers, ModuleContext } from '../../types';
import { presenceOf } from '../life/presence';
import { teamPort } from '../members/ports';
import { differencesOf } from './differences';
import { teamExchangeOf } from './exchange';
import { readTeamHealth } from './health';
import { lookAtTeamPlace } from './place';
import { addressOf, isServerPlace, lookAtServer, placeText } from './places';
import { teamServerRefusal } from './server/causes';

const CHECK_MS = 30_000;
type TransportMethod = 'team.checkPlace' | 'team.exchange' | 'team.exchangeNow' | 'team.readAgain' | 'team.movePlace' | 'team.health';

export function createTransportHandlers(ctx: ModuleContext): Partial<Handlers<TransportMethod & keyof TeamApi>> {
  const exchange = () => teamExchangeOf(ctx.requireSession(), ctx.app.settings);
  const compared = (view: TeamExchangeView): TeamExchangeView => {
    const differences = differencesOf(ctx.requireSession(), exchange().same?.seen().differences ?? []);
    return differences.length === 0 ? view : { ...view, differences };
  };
  return {
    'team.checkPlace': async (p) => {
      try {
        const place = placeText(p);
        if (!isServerPlace(place)) {
          const seen = await lookAtTeamPlace(place, ctx.requireSession().info.directory);
          // Dossier marqué d'ici par une création arrêtée en route : elle s'y reprend, et personne n'y échange encore.
          const isUnfinished = seen.teamId !== null && seen.teamId === teamPort(ctx.requireSession(), 'places').unfinished(place) && exchange().strange(seen.teamId).isOther !== true;
          if (isUnfinished) return { state: 'empty', message: null };
          return seen.teamId === null ? { state: 'empty', ...exchange().restartAt(seen) } : { state: 'team', message: null, ...exchange().strange(seen.teamId) };
        }
        const { teamId } = await lookAtServer(addressOf(place), AbortSignal.timeout(CHECK_MS));
        if (teamId === null && addressOf(place).code === null) throw teamServerRefusal('codeNeeded');
        return { state: teamId === null ? 'empty' : 'team', message: null, ...(teamId === null ? {} : exchange().strange(teamId)) };
      } catch (e) {
        if (!PosError.is(e) || e.code === 'WORKSPACE_NOT_OPEN') throw e;
        return { state: 'unusable', message: e.message };
      }
    },
    'team.exchange': () => compared(exchange().view()),
    'team.exchangeNow': async () => compared(await exchange().now()),
    'team.readAgain': async () => {
      if (ctx.requireSession().inBatch) throw new PosError('VALIDATION', 'Une opération en plusieurs étapes est en cours. Réessayez dans un instant.');
      const at = exchange();
      const { same } = at;
      const apart = new Set(same?.seen().differences.map((d) => d.scope));
      if (apart.size > 0) same!.readAgain(apart);
      return compared(await at.now());
    },
    'team.health': ({ measure }) => readTeamHealth(ctx, () => exchange().state(measure), () => exchange().same?.seen() ?? null),
    'team.movePlace': (p) => presenceOf(ctx.requireSession(), ctx).still(() => exchange().move(placeText(p), p.restart)),
  };
}
