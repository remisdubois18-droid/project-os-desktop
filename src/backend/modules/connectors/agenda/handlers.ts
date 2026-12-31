/** Gestionnaires `connectors.agenda…` (D-586), inscrits par une ligne dans `connectors/index.ts`. */
import type { ConnectorsAgendaResults } from '../../../../core/contracts/api/connectors-agenda';
import type { Handlers, ModuleContext } from '../../types';
import { microsoftSuite } from '../microsoft/handlers';
import { AgendaService } from './service';

export function agendaHandlers(ctx: ModuleContext): Handlers<keyof ConnectorsAgendaResults & string> {
  const svc = (): AgendaService => {
    const s = ctx.requireSession();
    // Le service du compte Microsoft 365 est ouvert par son propre module, avec ses liens vers le reste du produit.
    microsoftSuite(ctx);
    return s.service(
      'connectors.agenda',
      (x) =>
        new AgendaService(
          x,
          ctx.secrets,
          {
            schedule: async (p) => (await ctx.app.call('meetings.schedule', p)).meeting.id,
            setHours: async (meetingId, hours) => void (await ctx.app.call('meetings.setAccess', { meetingId, hours })),
          },
          ctx.app.settings,
        ),
    );
  };
  return {
    'connectors.agendaConnections': (p) => svc().list(p ?? {}),
    'connectors.agendaCalendars': (p) => svc().calendars(p),
    'connectors.agendaCreate': (p) => svc().create(p),
    'connectors.agendaUpdate': (p) => svc().update(p),
    'connectors.agendaSetSecret': (p) => svc().setSecret(p),
    'connectors.agendaArchive': (p) => svc().archive(p),
    'connectors.agendaAnalyse': (p) => svc().analyse(p.id),
    'connectors.agendaApply': (p) => svc().apply(p),
    'connectors.agendaProgress': (p) => svc().progress(p.id),
    'connectors.agendaStop': (p) => svc().stop(p.id),
    'connectors.agendaRuns': (p) => svc().runs(p.id),
  };
}
