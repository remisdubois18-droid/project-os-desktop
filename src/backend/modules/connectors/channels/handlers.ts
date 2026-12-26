/** Gestionnaires des canaux de discussion (D-588), réunis dans `connectors/index.ts`. */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { ConnectorsCanauxResults } from '../../../../core/contracts/api/connectors-canaux';
import { calendarsForProject } from '../../../../core/domain/workcal-lent';
import { calendarFor } from '../../../../core/domain/workcal-resolve';
import { lateUnitOf } from '../../../../core/ui/layout';
import type { Handlers, ModuleContext } from '../../types';
import { ChannelService } from './service';

type ChannelMethod = Extract<keyof ConnectorsApi & string, keyof ConnectorsCanauxResults & `connectors.channel${string}`>;

export function channelHandlers(ctx: ModuleContext): Handlers<ChannelMethod> {
  const svc = () =>
    ctx.requireSession().service(
      'connectors.channels',
      (s) =>
        new ChannelService(s, ctx.secrets, {
          meeting: (meetingId) => ctx.app.call('meetings.get', { meetingId }),
          calendarOf: async (projectId, today) => {
            try {
              // Au choix de la personne (D-620) ; `null` : jours du calendrier.
              if (lateUnitOf((await ctx.app.call('ui.getPreferences')).entries) === 'calendar') return null;
              const calendars = calendarsForProject(await ctx.app.call('workcal.get'), projectId);
              return (who) => calendarFor(who, calendars, { asOf: today }).calendar;
            } catch {
              return null;
            }
          },
        }),
    );
  return {
    'connectors.channels': (p) => svc().list(p ?? {}),
    'connectors.channelCreate': (p) => svc().create(p),
    'connectors.channelSetAddress': (p) => svc().setAddress(p),
    'connectors.channelArchive': (p) => svc().archive(p),
    'connectors.channelPreview': (p) => svc().preview(p),
    'connectors.channelSend': (p) => svc().send(p),
    'connectors.channelSends': (p) => svc().sends(p.id),
  };
}
