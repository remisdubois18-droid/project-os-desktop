/**
 * Supprimer ou effacer un projet partagé avec une équipe : le geste vaut chez tout le monde. La fenêtre le dit avant, nomme les personnes et
 * propose d'arrêter d'abord le partage, pour que chacun garde sa copie. Lecture en échec : la phrase prudente reste, jamais celle d'un projet à soi.
 */
import { useEffect, useRef, useState } from 'react';
import type { Project } from '../../../core/contracts/entities';
import { sharedReach, type SharedReach } from '../../../core/team/reach';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import { ERASE_KEEPS_LOTS, REACH_UNKNOWN, STOP_SHARING_BUTTON, sharedWarning, sharingStopped, stopSharingAdvice } from './project-trash-model';

export interface SharedProjectState {
  /** `null` : le geste ne concerne que cet ordinateur. */
  reach: SharedReach | null;
  /** Le partage a été lu : avant, `reach` est vide sans rien prouver. */
  known: boolean;
  stopping: boolean;
  /** Partage arrêté depuis cette fenêtre. */
  stopped: boolean;
  error: ApiError | null;
  stop: () => void;
}

const readReach = async (projectId: string): Promise<SharedReach | null> => sharedReach(...(await Promise.all([call('team.project', { projectId }), call('team.overview')])));

/** À appeler dans la fenêtre de confirmation, au moment du geste : le partage a pu changer depuis l'ouverture de la page. */
export function useSharedProject(project: Pick<Project, 'id' | 'teamRights'>): SharedProjectState {
  const read = useQuery(async () => ({ reach: await readReach(project.id) }), [project.id]);
  const [stopping, setStopping] = useState(false);
  /** Ce qui reste partagé une fois l'arrêt fait : rien d'ordinaire, mais une autre copie du projet a pu être partagée aussi. */
  const [after, setAfter] = useState<{ reach: SharedReach | null } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const stop = async () => {
    setStopping(true);
    setError(null);
    try {
      await call('team.unshareProject', { projectId: project.id });
      setAfter({ reach: await readReach(project.id).catch(() => null) });
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setStopping(false);
    }
  };
  const reach = after ? after.reach : read.data ? read.data.reach : project.teamRights ? REACH_UNKNOWN : null;
  return { reach, known: after !== null || read.data !== undefined, stopping, stopped: after !== null && after.reach === null, error: error ?? (after || read.data ? null : read.error), stop: () => void stop() };
}

/** Présentation seule. `disabled` : le geste de la fenêtre est en cours. */
export function SharedProjectWarning({ shared, gesture, disabled }: { shared: SharedProjectState; gesture: 'delete' | 'erase'; disabled: boolean }) {
  const { reach, stopped } = shared;
  const warning = reach && sharedWarning(reach, gesture);
  const advice = reach && stopSharingAdvice(reach);
  const said = useRef<HTMLParagraphElement>(null);
  // Le bouton « Arrêter le partage » vient de disparaître : le clavier repart du résultat.
  useEffect(() => {
    if (stopped) said.current?.focus();
  }, [stopped]);
  return (
    <>
      {warning && (
        <div className="banner banner-warning ptrash-shared" data-testid="shared-project-warning">
          <p>
            <strong>{warning.who}</strong> {warning.what}
          </p>
          {gesture === 'erase' && <p>{ERASE_KEEPS_LOTS}</p>}
          {advice && <p>{advice}</p>}
          {reach.canStop && (
            <Button disabled={disabled || shared.stopping} onClick={shared.stop}>
              {STOP_SHARING_BUTTON}
            </Button>
          )}
        </div>
      )}
      <p className="ptrash-said" role="status" tabIndex={-1} ref={said}>
        {stopped ? sharingStopped(gesture) : ''}
      </p>
      <ErrorBanner error={shared.error} />
    </>
  );
}
