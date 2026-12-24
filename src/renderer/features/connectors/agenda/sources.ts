/**
 * Agenda dans les deux sens (D-586) : services proposés à l'écran. Un service qui passe par un compte du poste s'ajoute ici
 * par une entrée ; le formulaire, l'analyse et l'application sont communs.
 */
import type { AgendaProvider } from '../../../../core/connectors/agenda/port';
import { call } from '../../../api/client';

export interface AgendaSource {
  provider: AgendaProvider;
  label: string;
  /** Comptes du poste utilisables ; `null` : la personne saisit un serveur. */
  accounts: (() => Promise<{ id: string; label: string }[]>) | null;
  /** Dit quand aucun compte ne convient. */
  noAccount: string;
}

export const AGENDA_SOURCES: readonly AgendaSource[] = [
  { provider: 'caldav', label: 'Un serveur CalDAV (Nextcloud et autres)', accounts: null, noAccount: '' },
  {
    provider: 'microsoft',
    label: 'Outlook (compte Microsoft 365)',
    accounts: async () => (await call('connectors.m365Accounts')).filter((a) => a.mine && a.state === 'connected' && a.uses.agenda).map((a) => ({ id: a.id, label: a.username ? `${a.label} (${a.username})` : a.label })),
    noAccount: 'Aucun compte Microsoft 365 connecté avec l’usage « Agenda dans les deux sens ». Ajoutez-en un dans « Connecteurs », puis revenez ici.',
  },
  {
    provider: 'google',
    label: 'Google Agenda (compte Google)',
    accounts: async () => (await call('connectors.googleAccounts')).filter((a) => a.mine && a.state === 'connected' && a.uses.agenda === 'write').map((a) => ({ id: a.id, label: a.username ? `${a.label} (${a.username})` : a.label })),
    noAccount: 'Aucun compte Google connecté avec l’usage « lire et écrire » de l’agenda. Ajoutez-en un dans « Connecteurs », puis revenez ici.',
  },
];

export const sourceLabel = (p: AgendaProvider): string => (p === 'caldav' ? 'CalDAV' : p === 'microsoft' ? 'Outlook' : 'Google Agenda');
