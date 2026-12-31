/**
 * Rappel des projets clos arrivés à échéance (FDP-09, D-469), partagé par « Mon travail » (une ligne) et le bandeau de l'espace : lecture
 * de `retention.state`, relue à chaque changement et une fois par heure (un jour peut passer application ouverte). Sans règle, rien.
 */
import { useEffect } from 'react';
import type { RetentionState } from '../../core/contracts/api/retention';
import { announcedSentence, dueSentence } from '../../core/retention';
import { oldDataSentence } from '../../core/retention/old-data';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { useNavigation } from '../shell/navigation';
import { Button } from './ui';

/** Clé de la rubrique « Durées de conservation » de la partie « Paramètres ». */
export const RETENTION_SECTION_KEY = 'conservation';
const REREAD_MS = 60 * 60 * 1000;

export function useRetentionState() {
  const state = useQuery(() => call('retention.state'), [], (n) => n.some((x) => x.entityKind === 'project' || x.entityKind === 'workspace'));
  const reload = state.reload;
  useEffect(() => {
    const t = setInterval(reload, REREAD_MS);
    return () => clearInterval(t);
  }, [reload]);
  return state;
}

/** La phrase du rappel, ou `null` : rien à dire (aucune règle, aucun projet arrivé à échéance). */
export function retentionSentence(state: RetentionState): string | null {
  if (!state.rule) return null;
  const due = state.projects.filter((p) => p.due);
  if (due.length === 0) return null;
  const dates = due.flatMap((p) => p.eraseOn ?? []);
  return state.rule.mode === 'erase' && dates.length > 0 ? `${announcedSentence(dates)}.` : `${dueSentence(due.length)}.`;
}

/** Ligne de « Mon travail » : projets clos arrivés à échéance, et données qui dépassent une durée choisie (D-1431). */
export function RetentionLine() {
  const { data } = useRetentionState();
  const old = useQuery(() => call('retention.oldData'), [], (n) => n.some((x) => x.entityKind === 'workspace')).data;
  const nav = useNavigation();
  const text = [data ? retentionSentence(data) : null, old ? oldDataSentence(old.kinds) : null].filter((x) => x !== null).join(' ');
  if (text === '') return null;
  return (
    <p className="small" role="status" data-testid="my-work-retention">
      {text}{' '}
      <Button size="sm" variant="ghost" onClick={() => nav.navigate({ kind: 'section', key: RETENTION_SECTION_KEY })}>
        Voir les durées de conservation
      </Button>
    </p>
  );
}
