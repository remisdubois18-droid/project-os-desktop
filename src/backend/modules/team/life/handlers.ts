/** Vie d'équipe (D-540) : présence, fiches ouvertes, éléments confiés, avis (D-618). */
import type { TeamLifeApi } from '../../../../core/contracts/api/team-life';
import type { Handlers, ModuleContext } from '../../types';
import { handedOver } from './handed';
import { noticesOf, readNotice } from './notices';
import { presenceOf } from './presence';

export function createLifeHandlers(ctx: ModuleContext): Handlers<keyof TeamLifeApi & string> {
  const presence = () => presenceOf(ctx.requireSession(), ctx);
  return {
    'team.here': ({ active, opened }) => {
      presence().screen(active, opened);
      return presence().view();
    },
    'team.presence': () => presence().view(),
    'team.setPresence': ({ shown }) => {
      ctx.app.settings.update((draft) => void (draft.teamPresence = shown));
      presence().settingChanged();
      return presence().view();
    },
    'team.handedOver': ({ name, itemIds }) => handedOver(ctx.requireSession(), name, itemIds),
    'team.notices': () => noticesOf(ctx.requireSession(), ctx),
    'team.readNotice': ({ mark }) => readNotice(ctx.requireSession(), ctx, mark),
  };
}
