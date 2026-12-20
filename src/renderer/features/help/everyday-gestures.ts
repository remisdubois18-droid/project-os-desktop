/**
 * Aide › « Pour commencer » (audit du 18/12/2026, PAR-T18) : six gestes de tous les jours, chacun dit en une phrase où il se fait,
 * avec un bouton qui y mène. Un geste qui se fait dans un projet mène au choix du projet (« Choisir le projet ») : l'Aide ne sait
 * pas quel projet la personne veut ouvrir. Puis la recherche dans l'Aide (`searchHelp`) : sans IA, mots de la saisie pliés
 * (casse, accents) et mots vides retirés, sur la même règle que « Rechercher ou demander » (`features/search/gestures.ts`, que
 * les frontières des modules ne laissent pas importer ici) ; chaque mot doit commencer un mot du sujet.
 * Fonctions pures : la même règle sert l'écran et les essais.
 */
import type { Route } from '../../shell/navigation';
import { routeOf } from '../../shell/menu/model';
import { searchFold } from '../../../core/domain/search-text';
import { FUNCTION_TOPICS } from './functions-help';

export interface EverydayGesture {
  id: string;
  /** Ce qu'on fait (« Ajouter une tâche »). */
  title: string;
  /** Où et comment, en une ou deux phrases. */
  how: string;
  /** Mots voisins pour la recherche dans l'Aide. */
  words: string;
  /** `project` : le geste se fait dans un projet (le bouton mène au choix du projet) ; sinon la clé de l'entrée du menu. */
  target: 'project' | string;
}

export const EVERYDAY_GESTURES: readonly EverydayGesture[] = [
  {
    id: 'tache',
    title: 'Ajouter une tâche',
    how: 'Ouvrez le projet, puis l’espace « Tâches » du menu de gauche : le bouton bleu en haut de la page (« + Action ») ajoute une tâche. Donnez-lui un responsable et une date.',
    words: 'tache action faire travail carte element responsable echeance',
    target: 'project',
  },
  {
    id: 'risque',
    title: 'Noter un risque',
    how: 'Ouvrez le projet, espace « Risques et décisions », rubrique « Risques et points ouverts » : ajoutez le risque, puis dites sa probabilité et son impact.',
    words: 'risque menace danger raid probabilite impact criticite probleme',
    target: 'project',
  },
  {
    id: 'reunion',
    title: 'Préparer une réunion',
    how: 'Dans le projet, espace « Réunions et communication » : « Planifier une réunion », puis l’ordre du jour. Les réunions de tous les projets sont dans « Réunions » (partie « Portefeuille »).',
    words: 'reunion comite copil ordre jour convoquer compte rendu preparer planifier',
    target: 'shell:meetings',
  },
  {
    id: 'decision',
    title: 'Enregistrer une décision',
    how: 'Ouvrez le projet, espace « Risques et décisions », rubrique « Décisions » : notez ce qui est décidé, par qui et quand.',
    words: 'decision decider arbitrage arbitrer valider registre',
    target: 'project',
  },
  {
    id: 'retards',
    title: 'Voir ce qui est en retard',
    how: '« Mon travail » (partie « Ma journée ») réunit ce qui demande votre attention dans tous vos projets : retards, réunions de la semaine, décisions attendues.',
    words: 'retard attention aujourd hui jour semaine travail tache action rappel echeance',
    target: 'shell:my-work',
  },
  {
    id: 'projet',
    title: 'Créer un projet',
    how: '« Projets » (partie « Portefeuille ») : le bouton « Nouveau projet » crée un projet à partir d’une méthode.',
    words: 'creer nouveau projet demarrer methode lancer',
    target: 'shell:projects',
  },
];

/** Écran où mène le bouton d'un geste : le choix du projet pour un geste fait dans un projet. */
export function gestureRoute(g: EverydayGesture): Route {
  return g.target === 'project' ? { kind: 'project-choice' } : routeOf(g.target);
}

/** Texte du bouton d'un geste. */
export function gestureButton(g: EverydayGesture): string {
  return g.target === 'project' ? 'Choisir le projet' : 'Y aller';
}

const foldedWords = (text: string) => searchFold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 0);
const singular = (w: string) => (w.length > 3 && (w.endsWith('s') || w.endsWith('x')) ? w.slice(0, -1) : w);

/** Mots ignorés dans la saisie : ceux de « Rechercher ou demander », puis les mots de question (« c’est quoi », « où est »). */
const HELP_STOP = new Set([
  ...['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'a', 'au', 'aux', 'et', 'ou', 'en', 'dans', 'sur', 'pour', 'je', 'veux', 'voudrais', 'comment'],
  ...['mon', 'ma', 'mes', 'ce', 'cette', 'faire', 'vers', 'par', 'avec', 'qui', 'que', 'quoi'],
  ...['c', 'est', 'on', 'se', 'si', 'j', 'il', 'y', 'peux', 'peut', 'faut', 'dois', 'doit', 'quel', 'quelle', 'sont', 'trouve', 'trouver'],
]);

/** Mots utiles d'une saisie (pliés, sans mots vides, au singulier). */
export function helpQueryWords(query: string): string[] {
  return foldedWords(query)
    .filter((w) => !HELP_STOP.has(w))
    .map(singular);
}

/** Vrai quand chaque mot utile de la saisie commence un mot du texte (au singulier comme au pluriel). */
function matches(words: readonly string[], text: string): boolean {
  const pool = foldedWords(text).map(singular);
  return words.every((w) => pool.some((p) => p.startsWith(w)));
}

export interface HelpSearchResult {
  /** Gestes de tous les jours qui répondent (identifiants). */
  gestures: string[];
  /** Sujets de « Les fonctions principales » qui répondent (identifiants). */
  topics: string[];
}

/** Sujets de l'Aide qui répondent à la saisie ; `null` quand la saisie ne contient aucun mot utile. */
export function searchHelp(query: string): HelpSearchResult | null {
  const words = helpQueryWords(query);
  if (words.length === 0) return null;
  return {
    // Le titre et les mots voisins seulement : la phrase « où » nomme des espaces partagés (« Risques et décisions »).
    gestures: EVERYDAY_GESTURES.filter((g) => matches(words, `${g.title} ${g.words}`)).map((g) => g.id),
    topics: FUNCTION_TOPICS.filter((t) => matches(words, `${t.title} ${t.text}`)).map((t) => t.id),
  };
}
