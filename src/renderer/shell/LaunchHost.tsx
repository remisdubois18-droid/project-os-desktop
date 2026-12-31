/** Reçoit les demandes venues de Windows (D-1105, D-1106) : lien d'une fiche, « Ma journée », « Rechercher ». N'affiche rien. */
import { useEffect, useRef } from 'react';
import { parseLaunchRequest } from '../../core/ui/launch-request';
import { useToast } from '../components/toast';
import { useNavigation, type Route } from './navigation';
import { hasUnsavedDraft, otherDialogOpen } from '../features/search/use-search';
import { routeOfLink } from './open-link';

const bridge = (globalThis as { projectOsLaunch?: { onRequest(listener: (message: unknown) => void): () => void } }).projectOsLaunch;

/** Phrase commencée dans l'ajout rapide, ou dictée en cours : quitter l'écran les perdrait. */
const addingTask = (): boolean => [...document.querySelectorAll<HTMLInputElement>('.quick-add input')].some((i) => i.value.trim() !== '') || document.querySelector('[data-dictation]:not([data-dictation="idle"])') !== null;

export function LaunchHost({ onSearch }: { onSearch: () => void }) {
  const toast = useToast();
  const { navigate } = useNavigation();
  const latest = useRef({ toast, navigate, onSearch });
  latest.current = { toast, navigate, onSearch };
  useEffect(() => {
    // Une fenêtre ouverte ou une saisie en cours garde la main : la demande attend un clic au lieu de les fermer.
    const show = (route: Route, label: string) => {
      const go = () => latest.current.navigate(route);
      if (otherDialogOpen() || hasUnsavedDraft() || addingTask()) latest.current.toast.info(`Finissez ce que vous écrivez, puis ouvrez ${label}.`, { actions: [{ label: 'Ouvrir', run: go }] });
      else go();
    };
    return bridge?.onRequest((raw) => {
      const m = parseLaunchRequest(raw);
      if (m?.kind === 'day') show({ kind: 'my-work' }, '« Mon travail »');
      else if (m?.kind === 'search' && !otherDialogOpen()) latest.current.onSearch();
      else if (m?.kind === 'project') show({ kind: 'project', projectId: m.projectId, tab: m.tab }, 'le projet');
      else if (m?.kind === 'item') void routeOfLink(m).then((r) => ('why' in r ? latest.current.toast.error('Le lien n’a rien ouvert', [r.why]) : show(r.route, 'la fiche')));
    });
  }, []);
  return null;
}
