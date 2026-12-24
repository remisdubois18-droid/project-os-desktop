/**
 * Agenda dans les deux sens (D-586) : registre des ports par service. Un nouveau service s'ajoute ici par une ligne ; tout le
 * reste (comparaison, analyse, application, écran) est commun.
 */
import type { AgendaServer } from '../../../../core/contracts/api/connectors-agenda';
import type { AgendaPort, AgendaProvider } from '../../../../core/connectors/agenda/port';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { googleAgendaPort } from '../google/agenda-port';
import { MicrosoftSuiteService } from '../microsoft/service-suite';
import { caldavPort } from './caldav-port';
import { graphAgendaPort } from './graph-port';

/** Ce qu'un port sait de la connexion. */
export interface AgendaPortConnection {
  /** Compte du poste (Microsoft 365, Google) ; `null` : serveur saisi. */
  accountId: string | null;
  /** Serveur saisi (CalDAV) ; `null` : compte. */
  server: AgendaServer | null;
  /** Mot de passe ou jeton du serveur saisi, lu au coffre et déjà contrôlé pour cette adresse ; `null` sinon. */
  secret: string | null;
}

export type AgendaPortFactory = (session: WorkspaceSession, secrets: SecretStore, connection: AgendaPortConnection) => AgendaPort;

export const stationZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export const AGENDA_PORTS: Readonly<Partial<Record<AgendaProvider, AgendaPortFactory>>> = {
  caldav: (s, _secrets, c) => caldavPort({ server: c.server!, secret: c.secret, stationZone: stationZone(), now: () => s.now() }),
  // Le service du compte est ouvert par `microsoft/handlers.ts`, avec ses liens vers le reste du produit.
  microsoft: (s, _secrets, c) => {
    const accounts = s.service<MicrosoftSuiteService>('connectors.m365', () => {
      throw new Error('Service Microsoft 365 non ouvert.');
    });
    return graphAgendaPort({ exchange: (req) => accounts.agendaExchange(c.accountId!, req), stationZone: stationZone() });
  },
  google: (s, secrets, c) => googleAgendaPort(s, secrets, c.accountId!),
};
