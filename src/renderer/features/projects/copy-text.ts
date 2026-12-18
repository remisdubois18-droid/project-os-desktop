/**
 * Aides de texte de la vue « copie partielle » (lot L5-3b ; arbitrage REP-20261009-2200-K-U-VUE-PARTIELLE) :
 * libellés du périmètre, champs neutres (« — », jamais « Invalid Date » ni valeur inventée), nom de méthode.
 * Feuille sans dépendances d'écran : importable partout sans cycle.
 */
import type { MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { plural } from '../../components/text';
import { formatDateTime } from '../../components/ui';

/** Vrai pour une entité rendue d'une copie partielle (`copy?: true`, contrat `entities.ts`). */
export function isCopy(entity: { copy?: true } | null | undefined): boolean {
  return entity?.copy === true;
}

/** Compteur « N élément(s) visible(s) dans votre périmètre » — jamais un total implicite pour une copie. */
export function copyScopeCount(n: number): string {
  return plural(n, 'élément visible dans votre périmètre', 'éléments visibles dans votre périmètre', 'Aucun élément visible dans votre périmètre');
}

/** Note permanente de l'historique d'une copie : les éléments hors périmètre n'y figurent pas. */
export const COPY_HISTORY_NOTE = 'Les événements des éléments hors de votre périmètre ne sont pas affichés.';

/** Liste vide d'une copie : dit le périmètre, jamais « 0 élément » seul. */
export const COPY_EMPTY_TITLE = 'Aucun élément visible dans votre périmètre';
export const COPY_EMPTY_DETAIL = 'D’autres éléments peuvent exister dans ce projet.';

/**
 * Libellé « Méthode » d'un projet : le nom de la version résolue (catalogue local ou définition embarquée) ;
 * sinon « Méthode inconnue sur ce poste » (définition vide de secours du backend), jamais un nom inventé.
 */
export function methodBadgeLabel(method: MethodVersionRecord, project: Project): string {
  const name = method.name.trim();
  if (!name) return 'Méthode inconnue sur ce poste';
  const version = project.methodVersion || method.version;
  return version ? `${name} · v${version}` : name;
}

/**
 * En-tête du projet (D-462) : le nom de la méthode seul, sans numéro de version (il n'aide pas à travailler). Le numéro
 * reste dans la bulle d'aide du repère, dans la fiche du projet et dans la page Méthodes.
 */
export function methodHeaderLabel(method: MethodVersionRecord): string {
  return method.name.trim() || 'Méthode inconnue sur ce poste';
}

/** Bulle d'aide du repère de méthode : le numéro de version qu'affiche la fiche du projet. */
export function methodHeaderTitle(method: MethodVersionRecord, project: Project): string {
  const name = method.name.trim();
  const version = project.methodVersion || method.version;
  if (!name) return 'La méthode de ce projet n’est pas disponible sur ce poste';
  return `Méthode du projet : ${name}, version ${version}. Elle ne change que si vous passez ce projet à une autre version.`;
}

/**
 * Date-heure affichable ou `null` : chaîne vide ou invalide (« Invalid Date », 1970 de secours) jamais rendue —
 * l'appelant affiche alors « — » ou rien (champs neutres d'une copie).
 */
export function neutralDateTime(iso: string | null | undefined): string | null {
  if (!iso || !iso.trim()) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return formatDateTime(iso);
}
