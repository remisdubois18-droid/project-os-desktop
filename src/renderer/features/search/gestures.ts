/**
 * S8 de l'audit de simplicité (D-444, demande de rémis du 17/12/2026 : « un espace recherche, pour que les experts trouvent
 * directement ce qu'ils veulent faire ») — gestes trouvés **sans IA** à partir de ce qu'on écrit : « ajouter un risque »,
 * « exporter vers MS Project », « clôturer le projet », « sauvegarde »… Chaque geste mène à la page qui le porte (rubrique de
 * l'application ou rubrique du projet affiché) ; rien n'est fait à la place de la personne.
 *
 * Sources, dans cet ordre : gestes nommés du projet affiché (ses espaces publiés par la page du projet), rubriques du projet,
 * gestes nommés de l'application, rubriques de l'application. Un geste dont la page n'existe pas ici (module absent, méthode
 * sans ce type) n'est jamais proposé. Fonction pure : la même règle sert l'écran et les essais.
 *
 * Correspondance : mots de la saisie pliés (casse, accents : `searchFold`), mots vides retirés ; chaque mot doit commencer un
 * mot du geste (nom, espace, mots voisins), au singulier comme au pluriel. Les gestes dont le nom contient les mots passent
 * avant ceux trouvés par un mot voisin.
 *
 * Chantier U3 de l'audit du 18/12/2026 : hors d'un projet, les gestes du projet récent sont proposés, son nom dans le chemin
 * (TRV-01) ; les mots du débutant sont compris (« créer », « nouveau » pour « ajouter », « tâche » pour « action » : `SAME_AS`) ;
 * une page dont le nom est exactement ce qui est tapé passe en tête (« planning ») ; à partir de trois mots, un geste qui en
 * a tous sauf un est proposé après les autres (TRV-03).
 */
import { searchFold } from '../../../core/domain/search-text';
import { spaceDef, spaceOfEntry } from '../../../core/ui/spaces';
import type { CurrentProjectNav } from '../projects/current-project-nav';
import type { Route } from '../../shell/navigation';

export interface Gesture {
  id: string;
  /** Ce qu'on fait, en mots simples (« Ajouter un risque »). */
  label: string;
  /** Où cela mène (« Projet Refonte › Risques et décisions › RAID »). */
  where: string;
  route: Route;
}

export interface GestureSources {
  /** Rubriques de l'application présentes (clé, nom), comme le menu les montre. */
  entries: readonly { key: string; label: string }[];
  /** Projet affiché et ses espaces ; `null` hors d'un projet. */
  project: CurrentProjectNav | null;
  /** U3 (TRV-01) : hors d'un projet, projet récent dont les gestes sont proposés ; absent ou `null` : aucun. */
  recent?: Pick<CurrentProjectNav, 'projectId' | 'projectName' | 'groups'> | null;
  /** Route d'une rubrique de l'application (celle du menu). */
  routeOf(key: string): Route;
  /**
   * Mots du projet de l'Aide (audit du 18/12/2026, TRV-14 ; `PROJECT_WORDS`, lus dans `docs/guide/LEXIQUE.md`) : « c'est quoi
   * un jalon » mène à leur définition. Absent : aucun geste de mot.
   */
  words?: readonly { id: string; word: string; aliases: readonly string[] }[];
}

type ProjectTabs = CurrentProjectNav['groups'][number]['tabs'];

interface ProjectGesture {
  label: string;
  words: string;
  /** Rubrique du projet qui porte le geste, choisie parmi celles du projet ; `undefined` : geste absent ici. */
  tab(groups: CurrentProjectNav['groups']): string | undefined;
}

interface AppGesture {
  label: string;
  words: string;
  /** Rubrique de l'application qui porte le geste. */
  entry: string;
}

const hasTab = (key: string) => (groups: CurrentProjectNav['groups']) => (groups.some((g) => g.tabs.some((t) => t.key === key)) ? key : undefined);
const firstOf = (...keys: string[]) => (groups: CurrentProjectNav['groups']) => keys.map((k) => hasTab(k)(groups)).find((k) => k !== undefined);
/** Première vue de la méthode rangée dans un espace (frise et Gantt : espace « Planning »). */
const viewIn = (space: string) => (groups: CurrentProjectNav['groups']) => groups.find((g) => g.key === space)?.tabs.find((t: ProjectTabs[number]) => t.key.startsWith('view:'))?.key;
const firstIn = (space: string) => (groups: CurrentProjectNav['groups']) => groups.find((g) => g.key === space)?.tabs[0]?.key;

/** Gestes nommés d'un projet : ce qu'une personne habituée tape pour y aller tout de suite. */
export const PROJECT_GESTURES: readonly ProjectGesture[] = [
  { label: 'Ajouter un risque', words: 'risque menace danger raid matrice criticite', tab: hasTab('tab:raid') },
  { label: 'Signaler un problème ou une hypothèse', words: 'probleme incident blocage hypothese raid', tab: hasTab('tab:raid') },
  { label: 'Enregistrer une décision', words: 'decision decider arbitrage arbitrer registre', tab: firstOf('tab:decisions', 'view:decisions') },
  { label: 'Demander un changement', words: 'changement demande impact derive avenant', tab: firstOf('view:changements', 'tab:changes') },
  { label: 'Planifier une réunion', words: 'reunion comite copil convoquer convocation date', tab: hasTab('tab:meetings') },
  { label: 'Préparer une réunion et son ordre du jour', words: 'ordre jour preparer convoquer convocation comite copil', tab: hasTab('tab:meetings') },
  { label: 'Rédiger le compte rendu d’une réunion', words: 'compte rendu proces verbal pv cr reunion passee tenue', tab: hasTab('tab:meetings') },
  { label: 'Exporter vers MS Project', words: 'ms microsoft project mpp mpx xml exporter planning', tab: viewIn('planning') },
  { label: 'Voir le Gantt et ajuster les dates', words: 'gantt diagramme planning dates frise decaler retard', tab: viewIn('planning') },
  { label: 'Recalculer le planning, chemin critique', words: 'recalculer chemin critique marge planning', tab: viewIn('planning') },
  { label: 'Enregistrer une référence du planning', words: 'reference baseline ecart comparer planning initial', tab: hasTab('baselines') },
  { label: 'Décider un jalon, passer à l’étape suivante', words: 'jalon etape phase valider passage go', tab: hasTab('phases') },
  { label: 'Ajouter une dépendance', words: 'dependance lien predecesseur successeur', tab: hasTab('tab:dependencies') },
  { label: 'Voir la charge des personnes', words: 'charge surcharge disponibilite capacite ressource personne', tab: firstOf('tab:workload', 'tab:resources') },
  // U1 (audit du 18/12/2026, TRV-04) : l'espace « Tâches » commence par la liste des tâches (`projectNavGroups`), jamais par les livrables.
  { label: 'Ajouter une tâche', words: 'tache action faire travail nouvelle creer', tab: firstIn('taches') },
  { label: 'Déplacer une carte du Kanban', words: 'kanban carte colonne tableau', tab: (groups) => groups.find((g) => g.key === 'taches')?.tabs.find((t) => searchFold(t.label).includes('kanban') || searchFold(t.label).includes('tableau'))?.key },
  { label: 'Préparer un point d’avancement', words: 'point avancement rapport meteo statut reporting flash', tab: hasTab('tab:reports') },
  { label: 'Ajouter une ligne budgétaire', words: 'budget cout depense montant argent euros enveloppe', tab: hasTab('tab:finance') },
  { label: 'Suivre un marché, un devis ou une commande', words: 'marche achat commande devis facture fournisseur', tab: hasTab('tab:procurement') },
  { label: 'Ajouter une partie prenante', words: 'partie prenante acteur influence interet raci', tab: hasTab('tab:stakeholders') },
  { label: 'Envoyer une communication', words: 'communication informer message annonce plan', tab: hasTab('tab:communications') },
  { label: 'Lancer un sondage', words: 'sondage enquete avis vote satisfaction', tab: hasTab('tab:surveys') },
  { label: 'Préparer la recette', words: 'recette test cas anomalie reserve campagne', tab: hasTab('tab:quality') },
  { label: 'Ajouter ou générer un document', words: 'document fichier piece generer note cadrage modele word pdf', tab: hasTab('tab:documents') },
  { label: 'Préparer une mise en production', words: 'mise production bascule mep deploiement garantie', tab: (groups) => groups.flatMap((g) => g.tabs).find((t) => searchFold(t.label).includes('mise') && searchFold(t.label).includes('production'))?.key },
  { label: 'Modifier la fiche du projet', words: 'fiche cadrage objectifs perimetre contexte description modifier', tab: hasTab('sheet') },
  { label: 'Clôturer le projet', words: 'cloturer cloture fermer terminer fin projet bilan', tab: hasTab('sheet') },
  { label: 'Voir l’historique du projet', words: 'historique journal modifie qui quand trace', tab: hasTab('history') },
  { label: 'Restaurer un élément supprimé', words: 'restaurer supprime corbeille efface recuperer', tab: hasTab('tab:trash') },
  { label: 'Importer dans le projet', words: 'importer import excel csv tableur fichier', tab: hasTab('tab:imports') },
];

/** Gestes nommés de l'application. */
export const APP_GESTURES: readonly AppGesture[] = [
  { label: 'Créer un projet', words: 'creer nouveau projet demarrer', entry: 'shell:projects' },
  { label: 'Faire ou restaurer une sauvegarde', words: 'sauvegarde sauvegarder copie securite restaurer backup perdre', entry: 'backup' },
  { label: 'Brancher l’assistant IA', words: 'ia assistant claude chatgpt openai ollama cle brancher intelligence artificielle', entry: 'providers' },
  { label: 'Poser une question à l’assistant', words: 'assistant ia question demander claude chatgpt', entry: 'assistant-ia' },
  { label: 'Changer l’apparence (clair, sombre)', words: 'apparence theme sombre clair couleur police taille', entry: 'apparence' },
  { label: 'Mes jours de travail et absences', words: 'jours travail conges vacances absence ferie temps partiel', entry: 'workdays' },
  { label: 'Créer ou modifier une méthode', words: 'methode statut workflow type champ studio', entry: 'studio' },
  { label: 'Modèles de documents', words: 'modele document gabarit word note', entry: 'documents' },
  { label: 'Importer un fichier (Excel, MS Project)', words: 'importer import excel csv ms project mpp tableur', entry: 'imports' },
  { label: 'Partager un projet par fichier', words: 'partager envoyer echanger fichier poste copie', entry: 'sharing' },
  { label: 'Voir toutes les réunions', words: 'reunions toutes agenda calendrier', entry: 'shell:meetings' },
  { label: 'Voir mon travail du jour', words: 'mon travail jour aujourd hui taches retard', entry: 'shell:my-work' },
  // U1 : hors d'un projet, « Mon travail » porte « Ajouter une tâche » (le projet se choisit dans la fenêtre).
  { label: 'Ajouter une tâche depuis Mon travail', words: 'ajouter tache action nouvelle creer', entry: 'shell:my-work' },
  { label: 'Voir le portefeuille de projets', words: 'portefeuille projets synthese vue ensemble meteo', entry: 'portfolio' },
  { label: 'Changer le mot de passe de l’espace ou gérer le coffre', words: 'coffre mot passe secret identifiant changer espace chiffrement', entry: 'vault' },
  { label: 'Mettre à jour l’application', words: 'mise jour version update nouveaute', entry: 'updates' },
  { label: 'Brancher un connecteur (GLPI, Microsoft 365…)', words: 'connecteur glpi microsoft 365 teams outlook sharepoint planner', entry: 'connectors' },
  // Audit du 18/12/2026 (TRV-14) : l'Aide se trouve par la recherche (elle reste hors des rubriques proposées).
  { label: 'Ouvrir l’aide', words: 'aide help comprendre expliquer explication guide mode emploi lexique mot', entry: 'shell:help' },
];

/** Mots ignorés dans la saisie : on écrit une phrase, pas des mots clés. */
const STOP = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'a', 'au', 'aux', 'et', 'ou', 'en', 'dans', 'sur', 'pour', 'je', 'veux', 'voudrais', 'comment', 'mon', 'ma', 'mes', 'ce', 'cette', 'faire', 'vers', 'par', 'avec', 'qui', 'que', 'quoi', 'vous',
  // « c'est quoi un jalon », « que veut dire RAID », « que signifie criticité » (TRV-14).
  'c', 'est', 'qu', 'veut', 'dire', 'signifie', 'quel', 'quelle']);

const wordsOf = (text: string) => searchFold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 0);
const singular = (w: string) => (w.length > 3 && (w.endsWith('s') || w.endsWith('x')) ? w.slice(0, -1) : w);

/** Mots utiles d'une saisie (pliés, sans mots vides, au singulier). */
export function queryWords(query: string): string[] {
  return wordsOf(query)
    .filter((w) => !STOP.has(w))
    .map(singular);
}

/**
 * U3 (TRV-03) : mots du débutant lus comme ceux des gestes, dans les deux sens au sein d'un groupe (pliés, au singulier).
 * « Créer un risque », « nouveau risque » et « noter un risque » trouvent « Ajouter un risque » ; « ajouter une décision » trouve
 * « Enregistrer une décision » ; « nouvelle tâche » trouve « Ajouter une action ».
 */
export const SAME_AS: readonly (readonly string[])[] = [
  ['ajouter', 'creer', 'nouveau', 'nouvel', 'nouvelle', 'noter', 'saisir', 'inscrire', 'enregistrer'],
  ['action', 'tache'],
  ['probleme', 'souci'],
  ['reunion', 'rendez'],
];

/** Formes d'un mot tapé : lui-même et les mots de son groupe (`SAME_AS`). */
function formsOf(word: string): readonly string[] {
  const group = SAME_AS.find((g) => g.includes(word));
  return group ? group : [word];
}

/**
 * 3 : le nom est exactement ce qui est tapé (« planning » → « Ouvrir « Planning » ») ; 2 : tous les mots dans le nom ; 1 : tous
 * trouvés (nom, espace ou mots voisins) ; 0,5 : trois mots ou plus, tous trouvés sauf un ; 0 : non retenu.
 */
function score(words: readonly string[], label: string, extra: string): number {
  if (words.length === 0) return 0;
  const inLabel = wordsOf(label).filter((w) => !STOP.has(w)).map(singular);
  const all = [...inLabel, ...wordsOf(extra).map(singular)];
  const found = (w: string, pool: readonly string[]) => formsOf(w).some((f) => pool.some((p) => p.startsWith(f)));
  if (inLabel.length === words.length && words.every((w) => inLabel.includes(w))) return 3;
  if (words.every((w) => found(w, inLabel))) return 2;
  const missing = words.filter((w) => !found(w, all)).length;
  if (missing === 0) return 1;
  return words.length >= 3 && missing === 1 ? 0.5 : 0;
}

/** Mots qui disent qu'on demande un sens, sans nommer le mot cherché (pliés, au singulier). */
const QUESTION_WORDS = new Set(['comprendre', 'sens', 'definition', 'signification', 'mot']);

/** La saisie demande le sens d'un mot (« c'est quoi RAID », « que veut dire jalon », « définition de criticité »). */
export function isWordQuestion(query: string): boolean {
  const w = wordsOf(query);
  const has = (a: string, b: string) => w.some((x, i) => x === a && w[i + 1] === b);
  return has('c', 'est') || has('veut', 'dire') || w.some((x) => x === 'signifie' || x.startsWith('definition') || x === 'comprendre' || x === 'sens');
}

/** Gestes qui répondent à la saisie, les plus proches d'abord, `max` au plus. */
export function findGestures(query: string, sources: GestureSources, max = 6): Gesture[] {
  const words = queryWords(query);
  if (words.length === 0 || words.every((w) => w.length < 2)) return [];
  const found: (Gesture & { score: number; rank: number })[] = [];
  const seen = new Set<string>();
  const add = (g: Gesture, s: number) => {
    const key = `${g.label}|${JSON.stringify(g.route)}`;
    if (s === 0 || seen.has(key)) return;
    seen.add(key);
    found.push({ ...g, score: s, rank: found.length });
  };

  // Projet affiché, sinon projet récent (U3, TRV-01) : même règle, son nom dans le chemin.
  const project = sources.project ?? sources.recent ?? null;
  const addProject = () => {
    if (!project) return;
    const tabSpace = new Map(project.groups.flatMap((g) => g.tabs.map((t) => [t.key, { space: g.label, tab: t.label }] as const)));
    const projectRoute = (tab: string): Route => ({ kind: 'project', projectId: project.projectId, tab });
    const whereOf = (tab: string) => {
      const at = tabSpace.get(tab)!;
      return at.space === at.tab ? `Projet « ${project.projectName} » › ${at.space}` : `Projet « ${project.projectName} » › ${at.space} › ${at.tab}`;
    };
    for (const g of PROJECT_GESTURES) {
      const tab = g.tab(project.groups);
      if (tab && tabSpace.has(tab)) add({ id: `projet:${g.label}`, label: g.label, where: whereOf(tab), route: projectRoute(tab) }, score(words, g.label, g.words));
    }
    for (const group of project.groups)
      for (const t of group.tabs) add({ id: `rubrique:${t.key}`, label: `Ouvrir « ${t.label} »`, where: whereOf(t.key), route: projectRoute(t.key) }, score(words, t.label, group.label));
  };

  const addApp = () => {
    const entries = new Map(sources.entries.map((e) => [e.key, e.label]));
    const partOf = (key: string) => spaceDef(spaceOfEntry(key)).label;
    // « Aide » n'appartient à aucune partie (D-348) : elle est dite seule.
    const appWhere = (key: string) => (key === 'shell:help' ? 'Aide' : `${partOf(key)} › ${entries.get(key)}`);
    for (const g of APP_GESTURES) {
      if (!entries.has(g.entry)) continue;
      add({ id: `appli:${g.label}`, label: g.label, where: appWhere(g.entry), route: sources.routeOf(g.entry) }, score(words, g.label, g.words));
    }
    for (const e of sources.entries) {
      if (e.key === 'shell:help') continue;
      add({ id: `section:${e.key}`, label: `Ouvrir « ${e.label} »`, where: partOf(e.key), route: sources.routeOf(e.key) }, score(words, e.label, partOf(e.key)));
    }
  };

  // Dans un projet, ses gestes d'abord ; hors d'un projet, à score égal, ceux de l'application passent avant ceux du projet récent.
  if (sources.project) {
    addProject();
    addApp();
  } else {
    addApp();
    addProject();
  }

  // Mots du projet : « Comprendre « Jalon » », trouvé par le mot ou l'un de ses autres mots (« RAID », « amont »). Les mots de
  // question (« comprendre », « définition ») ne suffisent pas : il faut un mot cherché. Une question (« c'est quoi »,
  // « que veut dire ») met la définition en tête ; sinon elle ne prend qu'une place laissée libre par les gestes et les rubriques.
  const asks = isWordQuestion(query);
  const asked = words.filter((w) => !QUESTION_WORDS.has(w));
  if (asked.length > 0) {
    for (const w of sources.words ?? []) {
      const found1 = score(asked, w.word, w.aliases.join(' '));
      add({ id: `mot:${w.id}`, label: `Comprendre « ${w.word} »`, where: 'Aide › Les mots du projet', route: { kind: 'help', panel: 'mots', word: w.id } }, found1 === 0 ? 0 : asks ? found1 + 2 : 0.5);
    }
  }

  return found
    .sort((a, b) => b.score - a.score || a.rank - b.rank)
    .slice(0, max)
    .map(({ id, label, where, route }) => ({ id, label, where, route }));
}

/**
 * U3 (GES-03) : la saisie ne nomme qu'un genre d'élément trouvé (« risques », « décision », « réunions en retard » n'en est pas
 * un : « retard » n'est pas un genre) ? Alors les éléments passent avant les gestes. `typeLabels` : genres des éléments et réunions
 * trouvés (jamais le libellé d'une pièce jointe ou d'une version de document).
 */
export function asksForGenre(query: string, typeLabels: readonly string[]): boolean {
  const words = queryWords(query);
  if (words.length === 0) return false;
  const genres = new Set(typeLabels.flatMap((l) => wordsOf(l).map(singular)));
  return words.every((w) => formsOf(w).some((f) => genres.has(f)));
}
