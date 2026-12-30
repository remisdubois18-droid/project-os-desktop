/**
 * Temps passés (chantier BAO-4, étape 2, UC-18) — ce que la **charge du projet** lit des temps : les restes à faire connus, et le prévu
 * par personne d'après les affectations de BAO-5. Noyau pur : ni base, ni horloge.
 *
 * Règle (fiche BAO-4) : la charge compte, pour un élément **ouvert** qui a des temps comptés, un reste réestimé ou un avancement noté, son **reste à faire**
 * au lieu de sa charge entière (`computeWorkload`, paramètre `remaining`), réparti à partir du jour du serveur inclus. Un élément sans aucun
 * temps compte pour sa charge saisie ; un élément **terminé** ou **annulé** n'y compte jamais (R-a, D-265 : l'onglet « Charge » montre le
 * travail qui reste à faire ; `includeDone` n'y a plus d'effet). Le prévu par personne d'un élément annulé : aucun (l'appelant passe `null`).
 */
import { roundAmount } from '../finance/format';
import { restOf } from '../resources';
import { leftToDo, type ItemSummary } from './summary';

/** Restes à faire connus d'un projet pour `computeWorkload` : jour du serveur et, par élément, le reste dans l'unité de la méthode. */
export interface WorkloadRemaining {
  /** Jour du serveur (AAAA-MM-JJ) : le reste est réparti à partir de ce jour, inclus (R-a). */
  readonly asOf: string;
  readonly byItem: ReadonlyMap<string, number>;
}

/**
 * Lecteur des restes à faire pour les modules qui calculent la charge (charge du projet, recalcul en lecture partielle) : le module
 * `timesheets` l'inscrit à l'ouverture de l'espace sous cette clé (`session.service`) ; un consommateur le retrouve par la même clé,
 * sans importer le module (même façon que `PEOPLE_DIRECTORY_SERVICE` et `RESOURCE_ASSIGNMENTS_SERVICE`). Sans module : `null`, la
 * charge reste celle d'avant.
 */
export const TIMESHEETS_REMAINING_SERVICE = 'timesheets.remaining';
export interface WorkloadRemainingSource {
  /**
   * Restes connus des éléments du projet (filtre `reads` de lecture partielle retiré, D-428 lot 3). Jamais d'erreur : illisibles,
   * `null` (aucun reste appliqué).
   */
  forProject(projectId: string): WorkloadRemaining | null;
}
export const NO_REMAINING_SOURCE: WorkloadRemainingSource = { forProject: () => null };

/**
 * Restes connus, d'après les lignes du tableau « prévu, réalisé, reste à faire » (`summarize`) : les seuls éléments **ouverts** dont le
 * reste est connu **et** qui ont des temps comptés (unité de la méthode), un reste réestimé appliqué ou un avancement noté (D-1365 : 80 % fait,
 * il reste un cinquième de la charge). Un élément sans rien de tout cela n'y est pas : sa charge saisie reste comptée en entier.
 */
export function remainingByItem(rows: readonly Pick<ItemSummary, 'itemId' | 'status' | 'actual' | 'remaining' | 'remainingSource' | 'progress'>[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    const left = leftToDo(r);
    if (r.status !== 'open' || left === null) continue;
    if (r.actual > 0 || r.remainingSource === 'reestimated' || r.progress) out.set(r.itemId, left);
  }
  return out;
}

/** Part d'un élément pour le prévu par personne : une personne de la liste (`null` : personne retirée) et sa part en %. */
export interface PlannedPart {
  readonly personId: string | null;
  readonly percent: number;
}

/**
 * Prévu par personne d'un élément (BAO-5 : part × charge) : chaque part sous sa personne ; le reste (100 % − total) à la personne en
 * charge de l'élément (`ownerId`, `null` : hors liste ou aucune) ; sans affectation, tout le prévu à la personne en charge. Une part
 * sans personne (retirée de la liste, hors liste) est comptée sous `null`, jamais perdue ni donnée à une autre. Arrondi au centième
 * par part, comme la charge du projet. Ordre : personnes par identifiant, « sans personne » à la fin. Sans prévu : aucune ligne.
 */
export function plannedByPerson(planned: number | null, parts: readonly PlannedPart[], ownerId: string | null): { personId: string | null; planned: number }[] {
  if (planned === null || !(planned > 0)) return [];
  const kept = parts.filter((p) => p.percent > 0);
  const percents = new Map<string | null, number>();
  for (const p of kept) percents.set(p.personId, (percents.get(p.personId) ?? 0) + p.percent);
  // Reste des parts : la règle de BAO-5 (`restOf`, 100 % − total, jamais négatif), pas une copie.
  const rest = restOf(kept);
  if (rest > 0) percents.set(ownerId, (percents.get(ownerId) ?? 0) + rest);
  return [...percents.entries()]
    .map(([personId, percent]) => ({ personId, planned: roundAmount((planned * percent) / 100) }))
    .sort((a, b) => (a.personId === null ? 1 : 0) - (b.personId === null ? 1 : 0) || ((a.personId ?? '') < (b.personId ?? '') ? -1 : 1));
}
