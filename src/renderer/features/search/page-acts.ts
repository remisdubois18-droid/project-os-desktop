/**
 * Gestes de la page ouverte dans « Rechercher ou demander » (D-1416) : « exporter », « imprimer », « filtrer »… La recherche lit les boutons
 * de l'en-tête et des barres d'outils que la page montre déjà ; choisir une ligne appuie sur le vrai bouton. Rien à déclarer, donc rien qui
 * puisse se périmer, et jamais un geste que la page ne permet pas.
 */
import type { Gesture } from './gestures';
import { matchScore } from './gestures';
import { queryWords } from '../../../core/ui/request-words';
import { pushTo } from '../../../core/domain/grouping';

/** Où les pages posent leurs gestes (docs/ergonomie/MODELES_ECRAN.md) : en-tête, emplacements communs, barres d'outils. */
export const ACT_ZONES = ['.create-group', '.page-actions', '.page-export', '.page-header-actions', '[class$="-toolbar"]', '[class*="-toolbar "]', '[class$="-filters"]', '.kanban-filter-row', '[data-testid="view-tools"]', '[data-testid="list-filters"]'].join();
/** Une aide, pas une liste : les gestes de la page passent devant, ils ne prennent pas la place des autres. */
const ACTS_MAX = 3;
export const PAGE_ACT_WHERE = 'Sur cette page';

export interface PageAct {
  name: string;
  button: HTMLButtonElement;
}

/** Mots voisins : ce que la personne écrit quand le bouton le dit autrement. */
const AROUND: readonly (readonly [RegExp, string])[] = [
  [/^export/i, 'exporter excel pdf word csv tableur imprimer impression telecharger sortir'],
  [/^imprim/i, 'papier pdf impression'],
  [/^(filtr|condition)/i, 'filtrer filtre trier critere condition chercher'],
  [/^affichage/i, 'colonne regrouper grouper trier vue affichage'],
  [/^couleur/i, 'colorer surligner condition'],
  [/^import/i, 'importer excel csv fichier'],
  [/^(\+|nouve|ajouter|creer|créer)/i, 'ajouter creer nouveau nouvelle'],
];

const nameOf = (b: HTMLButtonElement): string => (b.getAttribute('aria-label') ?? b.innerText).replace(/\s+/g, ' ').trim();
const usable = (b: HTMLButtonElement): boolean => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.getClientRects().length > 0 && !b.closest('[inert], dialog, [role="dialog"], [role="tablist"], .kanban-people, table');

/** L'en-tête de la page : ses gestes n'y sont qu'une fois, et passent devant ceux d'une liste. */
const HEAD = '.create-group, .page-actions, .page-export, .page-header-actions';

/** Boutons nommés que la page montre maintenant. Un nom porté par plusieurs boutons (une carte par marché…) n'est pas proposé : rien ne dit
 * lequel la personne veut. Celui de l'en-tête l'est quand même, s'il est seul. */
export function readPageActs(page: ParentNode | null = document.getElementById('contenu')): PageAct[] {
  const buttons = new Set([...(page?.querySelectorAll(ACT_ZONES) ?? [])].flatMap((zone) => [...zone.querySelectorAll('button')]));
  const found = new Map<string, HTMLButtonElement[]>();
  for (const button of buttons) {
    const name = nameOf(button);
    if (/\p{L}{3}/u.test(name) && usable(button)) pushTo(found, name, button);
  }
  return [...found].flatMap(([name, same]) => {
    const [button, ...others] = same.length === 1 ? same : same.filter((b) => b.closest(HEAD));
    return button && others.length === 0 ? [{ name, button }] : [];
  });
}

/** Gestes de la page qui répondent à tous les mots écrits, le nom avant les mots voisins. */
export function findPageActs(query: string, names: readonly string[], route: Gesture['route']): Gesture[] {
  const words = queryWords(query);
  if (words.length === 0 || words.every((w) => w.length < 2)) return [];
  return names
    .map((name, rank) => ({ name, rank, score: matchScore(words, name, AROUND.filter(([re]) => re.test(name)).map(([, w]) => w).join(' ')) }))
    .filter((a) => a.score > 0)
    .sort((a, b) => b.score - a.score || a.rank - b.rank)
    .slice(0, ACTS_MAX)
    .map(({ name }) => ({ id: `page:${name}`, label: name, where: PAGE_ACT_WHERE, route, action: { kind: 'page' as const, name } }));
}

/** Appuie sur le bouton, une fois la recherche fermée et la page rendue ; il a pu être refait entre-temps. */
export function pressPageAct(act: PageAct): void {
  setTimeout(() => {
    const button = act.button.isConnected ? act.button : readPageActs().find((a) => a.name === act.name)?.button;
    if (!button || !usable(button)) return;
    button.focus();
    button.click();
  });
}
