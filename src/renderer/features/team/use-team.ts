/** Lectures de l'équipe : relues à un rythme lent (des changements arrivent des autres) et après chaque geste d'un écran. */
import { useEffect } from 'react';
import type { TeamActiveView, TeamExchangeView, TeamOverview } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { useRunner, type Runner } from '../../components/use-runner';

const listeners = new Set<() => void>();
export function notifyTeamChanged(): void {
  for (const l of [...listeners]) l();
}

export function useReread(reload: () => void, everyMs: number): void {
  useEffect(() => {
    listeners.add(reload);
    const timer = window.setInterval(reload, everyMs);
    return () => {
      listeners.delete(reload);
      window.clearInterval(timer);
    };
  }, [reload, everyMs]);
}

/** Rythme d'un écran de l'équipe ouvert, et celui du bandeau, présent partout. */
export const PAGE_EVERY_MS = 5_000;
export const BANNER_EVERY_MS = 60_000;
const never = () => false;

/** `place` : relue aussi quand il change (l'écran affiché, pour le bandeau), pour ne pas contredire la page quittée. */
export function useTeam(everyMs = PAGE_EVERY_MS, place = ''): QueryState<TeamOverview> {
  const q = useQuery(() => call('team.overview'), [place], never);
  useReread(q.reload, everyMs);
  return q;
}

/** `null` : pas d'équipe, rien n'est demandé. */
export function useExchange(team: TeamActiveView | null, everyMs = PAGE_EVERY_MS): QueryState<TeamExchangeView | null> {
  const q = useQuery<TeamExchangeView | null>(() => (team ? call('team.exchange') : Promise.resolve(null)), [team?.id], never);
  useReread(q.reload, everyMs);
  return q;
}

/** Un geste à la fois ; tous les écrans de l'équipe sont relus ensuite, réussite ou non. */
export function useTeamRunner(): Runner {
  return useRunner({ once: true, onSettled: notifyTeamChanged });
}

/** Fermeture d'une fenêtre pendant son geste : sans effet, sinon le résultat ou le refus ne serait lu par personne. */
export const stay = (): void => undefined;

/** Fermer une fenêtre de saisie, par son bouton ou par Échap : la question n'est posée que si un choix a changé. */
export const closeAsking = (changed: boolean, close: () => void) => (): void => {
  if (!changed) return close();
  void askConfirm({ title: 'Quitter sans enregistrer ?', message: 'Vos choix ne seront pas gardés.', confirmLabel: 'Quitter sans enregistrer', cancelLabel: 'Continuer la saisie' }).then((ok) => ok && close());
};
