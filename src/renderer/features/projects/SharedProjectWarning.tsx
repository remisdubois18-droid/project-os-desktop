/**
 * Supprimer ou effacer un projet partagé avec une équipe : le geste vaut chez tout le monde. La fenêtre le dit avant, nomme les personnes et
 * propose d'arrêter d'abord le partage, pour que chacun garde sa copie. Lecture en échec : la phrase prudente reste, jamais celle d'un projet à soi.
 */
import { useState } from 'react';
import type { Project } from '../../../core/contracts/entities';
import { sharedReach, type SharedReach } from '../../../core/team/reach';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner } from '../../components/ui';
import { REACH_UNKNOWN, STOP_SHARING_BUTTON, sharedWarning, sharingStopped, stopSharingAdvice } from './project-trash-model';

export interface SharedProjectState {
  /** `null` : le geste ne concerne que cet ordinateur. */
  reach: SharedReach | null;
  stopping: boolean;
  /** Partage arrêté depuis cette fenêtre. */
  stopped: boolean;
  error: ApiError | null;
  stop: () => void;
}

/** À appeler dans la fenêtre de confirmation, au moment du geste : le partage a pu changer depuis l'ouverture de la page. */
export function useSharedProject(project: Pick<Project, 'id' | 'teamRights'>): SharedProjectState {
  const read = useQuery(async () => {
    const [view, team] = await Promise.all([call('team.project', { projectId: project.id }), call('team.overview')]);
    return { reach: sharedReach(view, team) };
  }, [project.id]);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const stop = async () => {
    setStopping(true);
    setError(null);
    try {
      await call('team.unshareProject', { projectId: project.id });
      setStopped(true);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setStopping(false);
      read.reload();
    }
  };
  const reach = stopped ? null : read.data ? read.data.reach : project.teamRights ? REACH_UNKNOWN : null;
  return { reach, stopping, stopped, error, stop: () => void stop() };
}

/** Présentation seule. `disabled` : le geste de la fenêtre est en cours. */
export function SharedProjectWarning({ shared, gesture, disabled }: { shared: SharedProjectState; gesture: 'delete' | 'erase'; disabled: boolean }) {
  const { reach } = shared;
  const warning = reach && sharedWarning(reach, gesture);
  return (
    <>
      {warning && (
        <div className="banner banner-warning ptrash-shared" data-testid="shared-project-warning">
          <p>
            <strong>{warning.who}</strong> {warning.what}
          </p>
          <p>{stopSharingAdvice(reach)}</p>
          {reach.canStop && (
            <Button disabled={disabled || shared.stopping} onClick={shared.stop}>
              {STOP_SHARING_BUTTON}
            </Button>
          )}
        </div>
      )}
      <p className="ptrash-said" role="status">
        {shared.stopped ? sharingStopped(gesture) : ''}
      </p>
      <ErrorBanner error={shared.error} />
    </>
  );
}
