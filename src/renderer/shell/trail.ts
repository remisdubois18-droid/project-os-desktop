/**
 * Pages vues, pour revenir en arrière (D-1393). Sans React ni écran : une suite de pages et la place où l'on est. En mémoire seulement, le
 * temps de l'Espace de travail ouvert. Une page de projet garde sa rubrique ; une fiche ouverte n'est pas une page.
 */
import type { Route } from './navigation';

export interface Place {
  route: Route;
  /** Projet ouvert le temps d'une fiche, depuis « Toutes les tâches » par exemple : la fermer ramène d'où l'on vient, sans laisser de pas. */
  passing?: true;
  /** La page du projet n'a pas encore dit quelle rubrique elle montre : celle-ci est seulement demandée, et n'existe peut-être plus. */
  asked?: true;
}
export interface Trail {
  places: readonly Place[];
  /** Place de la page affichée. */
  at: number;
  /** Place demandée, tant que la page n'est pas affichée : la garde d'une saisie peut encore dire non. */
  wanted?: number;
}

const MAX = 50;
export const NO_TRAIL: Trail = { places: [], at: -1 };

/** Page affichée. `tab` : rubrique montrée par le projet ouvert, si sa page l'a déjà dit. */
export function placeOf(route: Route, tab: string | undefined): Place {
  if (route.kind === 'project') {
    const shown = tab ?? route.tab;
    return { route: { kind: 'project', projectId: route.projectId, ...(shown === undefined ? {} : { tab: shown }) }, ...(route.returnTo === undefined ? {} : { passing: true }), ...(tab === undefined ? { asked: true } : {}) };
  }
  if (route.kind === 'section') return { route: { kind: 'section', key: route.key } };
  return { route: route.kind === 'my-work' ? { kind: 'my-work' } : route };
}

export const placeKey = ({ route: r }: Place): string => JSON.stringify([r.kind, r.kind === 'project' ? [r.projectId, r.tab] : r.kind === 'section' ? r.key : r.kind === 'projects' ? r.filter : null]);
const same = (a: Place | undefined, b: Place): boolean => a !== undefined && placeKey(a) === placeKey(b);
const projectOf = (p: Place | undefined): string | null => (p?.route.kind === 'project' ? p.route.projectId : null);
const put = (places: readonly Place[], at: number, place: Place): Place[] => places.map((p, i) => (i === at ? place : p));
/** Deux pages voisines identiques n'en font qu'une : un pas montre toujours autre chose. */
function joined(all: readonly Place[], at: number): Trail {
  const places: Place[] = [];
  let here = at;
  all.forEach((p, i) => {
    if (!same(places.at(-1), p)) places.push(p);
    else if (i <= at) here -= 1;
  });
  return { places, at: here };
}

/** La page affichée a changé. */
export function visit(trail: Trail, place: Place): Trail {
  const { places, at, wanted } = trail;
  const here = places[at];
  if (same(here, place) && (!here?.asked || place.asked)) return trail;
  const target = wanted === undefined ? undefined : places[wanted];
  if (target && wanted !== undefined) {
    if (same(target, place)) return { places: place.asked ? put(places, wanted, { ...target, asked: true }) : places, at: wanted };
    if (projectOf(target) !== null && projectOf(target) === projectOf(place) && projectOf(here) !== projectOf(place)) {
      // Le projet demandé s'affiche ; sa rubrique d'avant n'existe peut-être plus.
      return place.asked ? trail : joined(put(places, wanted, place), wanted);
    }
  }
  // La page dit enfin sa rubrique : elle remplace celle qui était demandée.
  if (here?.asked && projectOf(here) === projectOf(place)) return joined(put(places, at, { ...place, ...(here.passing ?? place.passing ? { passing: true } : {}) }), at);
  if (here?.passing && same(places[at - 1], place)) return { places: places.slice(0, at), at: at - 1 };
  const next = [...places.slice(0, at + 1), place].slice(-MAX);
  return { places: next, at: next.length - 1 };
}

/** Rubriques que ce projet n'a plus : à leur place, la page qu'il montre alors, la première de son menu. `tabs` : ses rubriques, dans l'ordre. */
export function withoutGone(trail: Trail, projectId: string, tabs: readonly string[]): Trail {
  const [first] = tabs;
  const gone = ({ route: r }: Place) => r.kind === 'project' && r.projectId === projectId && r.tab !== undefined && !tabs.includes(r.tab);
  if (first === undefined || !trail.places.some(gone)) return trail;
  return joined(trail.places.map((p) => (gone(p) ? { ...p, route: { kind: 'project', projectId, tab: first } } : p)), trail.at);
}

/** Un pas en arrière (-1) ou en avant (1) ; `null` : aucune page de ce côté. */
export function step(trail: Trail, by: -1 | 1): { trail: Trail; route: Route } | null {
  const wanted = trail.at + by;
  const place = trail.places[wanted];
  return place ? { trail: { ...trail, wanted }, route: place.route } : null;
}

/** La demande n'a pas abouti : la personne garde sa saisie. */
export const stay = ({ places, at }: Trail): Trail => ({ places, at });

/** Ici, Alt et une flèche servent à autre chose : écrire, déplacer une carte, une date, une ligne, une colonne ou une forme. */
const OWN_ARROWS =
  'input, textarea, select, [contenteditable="true"], [draggable="true"], [data-item-id], [data-item-ref], [data-plan-row], th, svg, canvas, .kanban-col-header, .wx-gantt, [role="grid"], [role="treegrid"], [role="tree"], [role="slider"], [role="separator"], [role="application"]';

type Key = Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'isComposing' | 'defaultPrevented' | 'target'>;
/** Alt + flèche, ou la touche « page précédente » de certains claviers. */
export function trailKey(e: Key): -1 | 1 | null {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  if (e.key === 'BrowserBack') return -1;
  if (e.key === 'BrowserForward') return 1;
  if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return null;
  const own = (e.target as Partial<Element> | null)?.closest?.(OWN_ARROWS);
  return own ? null : e.key === 'ArrowLeft' ? -1 : 1;
}
/** Boutons de côté de la souris. */
export const trailMouse = (e: Pick<MouseEvent, 'button' | 'defaultPrevented'>): -1 | 1 | null => (e.defaultPrevented ? null : e.button === 3 ? -1 : e.button === 4 ? 1 : null);
