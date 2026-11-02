/**
 * Favoris, récents et recherche d'un projet par son nom (T9a ; UC-04, UC-05 en partie). Règles pures, sans texte d'écran,
 * sans base : l'écran lit et écrit le document de préférences `project-os/ui-projects` (portée `projects` du module `ui`).
 * Rien ici ne touche un projet, son avancement ou ses nombres (D-66). La normalisation du texte est celle du noyau
 * (`foldText`, CH-12) : aucune règle de mots réécrite.
 */
import { foldText } from './text';

/** Nombre de favoris au plus (choix 1 de la fiche T9). */
export const FAVORITES_MAX = 30;
/** Nombre de récents au plus. */
export const RECENT_MAX = 8;
/** Le champ « Chercher un projet » n'apparaît qu'à partir de ce nombre de projets dans la liste affichée. */
export const SEARCH_MIN_PROJECTS = 6;
/** Longueur au plus du texte cherché, en signes. */
export const SEARCH_MAX_CHARS = 100;

export interface ProjectMarks {
  favorites: string[];
  recent: string[];
}

export const EMPTY_MARKS: ProjectMarks = { favorites: [], recent: [] };

export type AddFavoriteResult = { ok: true; marks: ProjectMarks } | { ok: false; marks: ProjectMarks };

/**
 * Retire des favoris et des récents les identifiants que `known` ne contient pas. Rend le **même objet** quand rien ne
 * part (aucune écriture à faire).
 */
export function pruneMarks(marks: ProjectMarks, known: ReadonlySet<string>): ProjectMarks {
  const favorites = marks.favorites.filter((id) => known.has(id));
  const recent = marks.recent.filter((id) => known.has(id));
  return favorites.length === marks.favorites.length && recent.length === marks.recent.length ? marks : { favorites, recent };
}

/**
 * Ajoute un favori à la fin, une seule fois. Au 31e, les identifiants que plus aucune liste ne montre (`known`) partent
 * d'abord ; s'il n'y a toujours pas de place, refus (`ok: false`) et `marks` rendu tel quel.
 */
export function addFavorite(marks: ProjectMarks, id: string, known: ReadonlySet<string>): AddFavoriteResult {
  if (marks.favorites.includes(id)) return { ok: true, marks };
  let base = marks;
  if (base.favorites.length >= FAVORITES_MAX) {
    const favorites = base.favorites.filter((f) => known.has(f));
    base = favorites.length === base.favorites.length ? base : { ...base, favorites };
  }
  if (base.favorites.length >= FAVORITES_MAX) return { ok: false, marks };
  return { ok: true, marks: { ...base, favorites: [...base.favorites, id] } };
}

/** Retire un favori ; rend le même objet s'il n'y était pas. */
export function removeFavorite(marks: ProjectMarks, id: string): ProjectMarks {
  return marks.favorites.includes(id) ? { ...marks, favorites: marks.favorites.filter((f) => f !== id) } : marks;
}

/** Remonte un projet en tête des récents (8 au plus). Déjà premier : rend le **même tableau** (aucune écriture). */
export function touchRecent(recent: readonly string[], id: string): string[] {
  if (recent[0] === id) return recent as string[];
  return [id, ...recent.filter((r) => r !== id)].slice(0, RECENT_MAX);
}

/** Texte cherché coupé à 100 signes (par signes entiers, jamais au milieu d'une paire de substitution) ; idempotent. */
export function cutSearch(query: string): string {
  const chars = Array.from(query);
  return chars.length <= SEARCH_MAX_CHARS ? query : chars.slice(0, SEARCH_MAX_CHARS).join('');
}

/**
 * Vrai si **tous** les mots du texte cherché sont dans le nom ou le code du projet, sans tenir compte des majuscules ni
 * des accents. Texte vide ou blanc : tout. Ne cherche rien d'autre que le nom et le code.
 */
export function matchesProjectSearch(query: string, project: { name: string; code: string | null }): boolean {
  const words = foldText(cutSearch(query)).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldText(`${project.name} ${project.code ?? ''}`);
  return words.every((w) => haystack.includes(w));
}

/** Le champ de recherche n'est offert qu'à partir de 6 projets dans la liste du filtre d'état choisi. */
export function searchFieldShown(projectCount: number): boolean {
  return projectCount >= SEARCH_MIN_PROJECTS;
}

/* ------------------------------------------------------------------ File d'écritures (sans lien avec l'écran) */

export type MarksTarget = 'workspace' | 'station';

/** Ce que la file lit juste avant d'écrire. `null` : lecture non permise. */
export interface MarksSnapshot {
  marks: ProjectMarks;
  accountKey: string | null;
  writesTo: MarksTarget | null;
}

export interface MarksIO {
  read(): Promise<MarksSnapshot | null>;
  write(marks: ProjectMarks, target: MarksTarget): Promise<void>;
}

export type UpdateStatus = 'written' | 'unchanged' | 'impossible';

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
export const sameMarks = (a: ProjectMarks, b: ProjectMarks) => sameList(a.favorites, b.favorites) && sameList(a.recent, b.recent);

/**
 * File d'écritures : chaque mise à jour relit le document, applique `mutate`, n'écrit **que si le résultat diffère**
 * (un projet déjà premier des récents ne réécrit rien), puis laisse la place à la suivante. Une mise à jour qui échoue
 * ne bloque pas les suivantes.
 */
export function createMarksQueue(io: MarksIO) {
  let tail: Promise<unknown> = Promise.resolve();
  function update(mutate: (current: ProjectMarks) => ProjectMarks): Promise<UpdateStatus> {
    const run = async (): Promise<UpdateStatus> => {
      const snap = await io.read();
      if (!snap || snap.accountKey === null || snap.writesTo === null) return 'impossible';
      const next = mutate(snap.marks);
      if (sameMarks(next, snap.marks)) return 'unchanged';
      await io.write(next, snap.writesTo);
      return 'written';
    };
    const result = tail.then(run, run);
    tail = result.catch(() => undefined);
    return result;
  }
  return { update };
}

