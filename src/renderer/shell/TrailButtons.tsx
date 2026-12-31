/**
 * Revenir à la page précédente (D-1393) : deux flèches à côté du bouton « Menu », Alt + flèche, et les boutons de côté de la souris. Les
 * flèches n'apparaissent qu'une fois une deuxième page ouverte. La garde d'une saisie est celle de tout changement d'écran.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { keyForWindow, pageCovered } from '../components/covering-window';
import { Sign } from '../components/icons';
import { confirmLeaveGuards } from '../components/leave-guard';
import { navTabKeys, type CurrentProjectNav } from '../features/projects/current-project-nav';
import type { Route } from './navigation';
import { NO_TRAIL, placeKey, placeOf, stay, step, trailKey, trailMouse, visit, withoutGone, type Trail } from './trail';

export interface TrailApi {
  back: boolean;
  forward: boolean;
  go(by: -1 | 1): void;
}

/** `go` rend faux si la personne garde sa saisie. */
export function useTrail(route: Route, projectNav: CurrentProjectNav | null, go: (route: Route) => Promise<boolean>): TrailApi {
  const [trail, setTrail] = useState<Trail>(NO_TRAIL);
  const place = placeOf(route, route.kind === 'project' && projectNav?.projectId === route.projectId ? projectNav.activeKey : undefined);
  // Une rubrique retirée depuis ne se rouvre pas : le chemin se lit sans elle, et l'on remonte plus loin.
  const shown = projectNav ? withoutGone(trail, projectNav.projectId, navTabKeys(projectNav)) : trail;
  const latest = useRef({ trail: shown, place, go, projectNav });
  latest.current = { trail: shown, place, go, projectNav };
  const key = `${placeKey(place)}${place.asked ? ' ?' : ''}`;
  useEffect(() => setTrail((t) => visit(t, latest.current.place)), [key]);
  const move = useCallback((by: -1 | 1) => {
    const now = latest.current;
    const next = step(now.trail, by);
    if (!next) return;
    setTrail(next.trail);
    const { route: to } = next;
    const nav = to.kind === 'project' && to.tab !== undefined && now.projectNav?.projectId === to.projectId ? now.projectNav : null;
    // Une autre rubrique du projet affiché : sa page reste montée, et c'est elle qui l'ouvre.
    const gone = nav ? confirmLeaveGuards().then((ok) => (ok && nav.openTab((to as { tab: string }).tab), ok)) : now.go(to);
    void gone.then((ok) => {
      if (!ok) setTrail(stay);
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const by = trailKey(e);
      if (by === null || keyForWindow(e.target)) return;
      e.preventDefault();
      move(by);
    };
    const onMouse = (e: MouseEvent) => {
      const by = trailMouse(e);
      if (by === null) return;
      e.preventDefault();
      if (!pageCovered()) move(by);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mouseup', onMouse);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mouseup', onMouse);
    };
  }, [move]);
  return { back: shown.at > 0, forward: shown.at < shown.places.length - 1, go: move };
}

const SIDES = [
  { by: -1, side: 'back', sign: 'previous', label: 'Page précédente', keys: 'Alt + ←' },
  { by: 1, side: 'forward', sign: 'next', label: 'Page suivante', keys: 'Alt + →' },
] as const;

export function TrailButtons({ trail }: { trail: TrailApi }) {
  if (!trail.back && !trail.forward) return null;
  return (
    <span className="trail-buttons" data-testid="trail">
      {SIDES.map(({ by, side, sign, label, keys }) => (
        // `aria-disabled` : au bout du chemin, le clavier reste sur la flèche.
        <button key={side} type="button" className="trail-button" aria-label={label} title={`${label} (${keys})`} aria-disabled={!trail[side] || undefined} onClick={() => trail.go(by)}>
          <Sign kind={sign} />
        </button>
      ))}
    </span>
  );
}
