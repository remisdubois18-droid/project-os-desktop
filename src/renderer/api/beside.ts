/** Fenêtre « à côté » (D-1393) : ce que son préchargement lui donne. Partout ailleurs, `besideBridge()` est nul. */
import type { ApiMethod, ApiResult } from '../../core/contracts/api';
import { closedNote, shownBeside } from '../../core/domain/project-writable';
import { TEAM_RUBRICS, type TeamRubric } from '../../core/team/profiles';

export interface BesideBridge {
  /** Projet demandé à l'ouverture. */
  projectId: string;
  /** Un autre projet demandé depuis la fenêtre principale. */
  onShow(listener: (projectId: string) => void): () => void;
  /** Ouvre ce projet dans la fenêtre principale, sur la même rubrique. */
  openInMain(projectId: string, tab?: string): void;
}

export const besideBridge = (): BesideBridge | null => (globalThis as { projectOsBesideView?: BesideBridge }).projectOsBesideView ?? null;

const READ_ALL = Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'read'])) as Record<TeamRubric, 'read'>;
type Reviewer = ApiResult<'docReview.list'>['circuits'][number]['reviewers'][number];
function readingOnly(reviewer: Reviewer): Reviewer {
  const read = { ...reviewer, canInscribe: false, canChange: false };
  delete read.canGive;
  return read;
}
type Shown = { [M in ApiMethod]?: (data: ApiResult<M>) => ApiResult<M> };
/**
 * Lectures dont la réponse dit elle-même ce que la personne peut changer. La partie locale répond d'après les droits de la personne, sans savoir
 * quelle fenêtre demande : ici, plus rien ne se change. Une lecture nouvelle qui porte un tel droit s'ajoute à cette table.
 */
const SHOWN: Shown = {
  'projects.list': (list) => list.map(shownBeside),
  'projects.get': (detail) => ({ ...detail, project: shownBeside(detail.project) }),
  'meetings.get': (detail) => ({ ...detail, editable: { agenda: false, content: false } }),
  'docReview.list': (list) => ({
    ...list,
    readOnly: list.readOnly ?? closedNote({ why: 'beside', at: null, removable: false }),
    circuits: list.circuits.map((c) => ({ ...c, reviewers: c.reviewers.map(readingOnly) })),
  }),
  'team.project': (view) => ({ ...view, canManage: false, canNameOwners: false, mine: view.mine && READ_ALL }),
  'bookings.list': (list) => list.map((b) => ({ ...b, may: null })),
};
/** Tout ce que lit la fenêtre « à côté » est en lecture : chaque écran retire ses gestes de lui-même. */
export function asShownBeside<M extends ApiMethod>(method: M, data: ApiResult<M>): ApiResult<M> {
  const shown = SHOWN[method] as ((data: ApiResult<M>) => ApiResult<M>) | undefined;
  return shown ? shown(data) : data;
}

/** Stockage de l'écran où l'on lit les choix du poste sans jamais y écrire : un choix fait ici tient le temps de la fenêtre. */
export function readingStorage(station: Storage): Storage {
  const here = new Map<string, string | null>();
  const keys = () => [...new Set([...Array.from({ length: station.length }, (_, i) => station.key(i)!), ...here.keys()])].filter((k) => here.get(k) !== null);
  return {
    get length() {
      return keys().length;
    },
    key: (i) => keys()[i] ?? null,
    getItem: (key) => (here.has(key) ? here.get(key)! : station.getItem(key)),
    setItem: (key, value) => void here.set(key, String(value)),
    removeItem: (key) => void here.set(key, null),
    clear: () => keys().forEach((key) => here.set(key, null)),
  };
}
/** À appeler avant tout écran : la fenêtre « à côté » ne change aucun choix du poste (thème, colonnes, présentations). */
export function keepStationChoices(screen: Window = window): void {
  if (besideBridge()) Object.defineProperty(screen, 'localStorage', { configurable: true, value: readingStorage(screen.localStorage) });
}
