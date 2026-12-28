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
 * Hors d'un projet (UX-01, D-640) : les gestes nommés sont proposés dans les derniers projets ouverts, dont le nom est toujours dit.
 *
 * Correspondance : mots de la saisie pliés (casse, accents : `searchFold`), mots vides retirés ; chaque mot doit commencer un
 * mot du geste (nom, espace, mots voisins), au singulier comme au pluriel. Les gestes dont le nom contient les mots passent
 * avant ceux trouvés par un mot voisin.
 */
import { searchFold } from '../../../core/domain/search-text';
import { isInnerPage, spaceDef, spaceOfEntry } from '../../../core/ui/spaces';
import { HOW_TO } from '../../../core/ui/how-to';
import type { CurrentProjectNav } from '../projects/current-project-nav';
import type { Route } from '../../shell/navigation';

export interface Gesture {
  id: string;
  /** Ce qu'on fait, en mots simples (« Ajouter un risque »). */
  label: string;
  /** Où cela mène (« Projet Refonte › Risques et décisions › RAID »). */
  where: string;
  route: Route;
  /** Fiche de l'Aide à montrer (résultat « Aide : … », NOV-02) ; la route est alors celle de l'Aide. */
  helpTopic?: string;
}

/** Clé de l'entrée « Aide » du menu. */
const HELP_ENTRY = 'shell:help';
/** NOV-16 (audit du 21/12/2026) : « aide » et ses voisins mènent à l'Aide. */
const HELP_WORDS = 'aide help guide mode emploi question tutoriel';

export interface GestureSources {
  /** Rubriques de l'application présentes (clé, nom), comme le menu les montre. */
  entries: readonly { key: string; label: string }[];
  /** Projet affiché et ses espaces ; `null` hors d'un projet. */
  project: CurrentProjectNav | null;
  /** Derniers projets ouverts, lus seulement hors d'un projet (`recent-projects.ts`). */
  recents?: readonly CurrentProjectNav[];
  /** Route d'une rubrique de l'application (celle du menu). */
  routeOf(key: string): Route;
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
  { label: 'Signaler un problème ou une hypothèse', words: 'probleme incident blocage hypothese raid bloque', tab: hasTab('tab:raid') },
  { label: 'Enregistrer une décision', words: 'decision decider arbitrage arbitrer registre', tab: firstOf('tab:decisions', 'view:decisions') },
  { label: 'Demander un changement', words: 'changement demande impact derive avenant', tab: firstOf('view:changements', 'tab:changes') },
  { label: 'Planifier une réunion', words: 'reunion comite copil ordre jour convoquer compte rendu proces verbal', tab: hasTab('tab:meetings') },
  { label: 'Exporter vers MS Project', words: 'ms microsoft project mpp mpx xml exporter planning', tab: viewIn('planning') },
  { label: 'Voir le Gantt et ajuster les dates', words: 'gantt diagramme planning dates frise decaler retard', tab: viewIn('planning') },
  { label: 'Recalculer le planning, chemin critique', words: 'recalculer chemin critique marge planning', tab: viewIn('planning') },
  { label: 'Enregistrer une référence du planning', words: 'reference baseline ecart comparer planning initial', tab: hasTab('baselines') },
  { label: 'Décider un jalon, passer à l’étape suivante', words: 'jalon etape phase valider passage go', tab: hasTab('phases') },
  { label: 'Ajouter une dépendance', words: 'dependance lien predecesseur successeur', tab: hasTab('tab:dependencies') },
  { label: 'Voir la charge des personnes', words: 'charge surcharge disponibilite capacite ressource personne equipe plan', tab: firstOf('tab:workload', 'tab:resources') },
  { label: 'Ajouter une action', words: 'action tache todo nouvelle creer faire travail', tab: firstIn('taches') },
  { label: 'Déplacer une carte du Kanban', words: 'kanban carte colonne tableau', tab: (groups) => groups.find((g) => g.key === 'taches')?.tabs.find((t) => searchFold(t.label).includes('kanban') || searchFold(t.label).includes('tableau'))?.key },
  { label: 'Préparer un point d’avancement', words: 'point avancement rapport meteo statut reporting flash', tab: hasTab('tab:reports') },
  { label: 'Ajouter une ligne budgétaire', words: 'budget cout depense montant argent euros enveloppe', tab: hasTab('tab:finance') },
  { label: 'Suivre un marché, un devis ou une commande', words: 'marche achat commande devis facture fournisseur', tab: hasTab('tab:procurement') },
  { label: 'Recevoir une livraison ou remettre du matériel', words: 'reception bon livraison materiel numero serie garantie stock', tab: hasTab('tab:procurement') },
  { label: 'Payer une facture', words: 'paiement echeance bon a payer acompte retenue garantie penalite', tab: hasTab('tab:procurement') },
  { label: 'Suivre une subvention ou l’argent d’un client', words: 'subvention financement financeur client facture versement recette argent recevoir encaisser justificatif prix journee', tab: hasTab('tab:income') },
  { label: 'Comparer les offres reçues', words: 'offre devis comparer comparaison choisir fournisseur matrice notes criteres prix', tab: hasTab('tab:procurement') },
  { label: 'Ajouter une partie prenante', words: 'partie prenante acteur influence interet raci role responsabilite', tab: hasTab('tab:stakeholders') },
  { label: 'Envoyer une communication', words: 'communication informer message annonce plan', tab: hasTab('tab:communications') },
  { label: 'Lancer un sondage', words: 'sondage enquete avis vote satisfaction', tab: hasTab('tab:surveys') },
  { label: 'Saisir les temps passés', words: 'temps passe heure jour feuille pointer pointage saisir', tab: hasTab('tab:timesheets') },
  { label: 'Préparer la recette', words: 'recette test cas anomalie reserve campagne', tab: hasTab('tab:quality') },
  { label: 'Ajouter ou générer un document', words: 'document fichier piece generer note cadrage livrable rediger modele word pdf', tab: hasTab('tab:documents') },
  { label: 'Remettre ou valider un livrable', words: 'livrable remettre remise valider validation refuser acceptation reserve critere', tab: hasTab('tab:deliverables') },
  { label: 'Suivre un déploiement par vagues', words: 'deploiement deployer vague site poste service migration inventaire installation etape', tab: hasTab('tab:rollout') },
  { label: 'Suivre une exigence, une preuve ou une assurance', words: 'exigence preuve conformite certificat attestation assurance habilitation validite echeance controle renouveler norme', tab: hasTab('tab:compliance') },
  { label: 'Inscrire des personnes à une formation', words: 'formation former session inscription inscrire place presence emargement personne formee', tab: hasTab('tab:training') },
  { label: 'Noter ou lever une réserve', words: 'reserve lever levee defaut malfacon chantier travaux visite compte rendu photo plan entreprise', tab: hasTab('tab:visits') },
  { label: 'Suivre ce qui reste après la clôture', words: 'suite cloture garantie contrat preavis resultat mesurer apres', tab: hasTab('tab:followups') },
  { label: 'Préparer une mise en production', words: 'mise production bascule mep deploiement garantie', tab: (groups) => groups.flatMap((g) => g.tabs).find((t) => searchFold(t.label).includes('mise') && searchFold(t.label).includes('production'))?.key },
  { label: 'Dérouler une opération heure par heure', words: 'deroule heure bascule coupure evenement operation etape minute retour arriere repetition', tab: hasTab('tab:runsheets') },
  { label: 'Modifier la fiche du projet', words: 'fiche cadrage objectifs perimetre contexte description modifier', tab: hasTab('sheet') },
  { label: 'Clôturer le projet', words: 'cloturer cloture fermer terminer fin projet bilan', tab: hasTab('sheet') },
  { label: 'Archiver ou supprimer le projet', words: 'archiver supprimer effacer retirer corbeille', tab: hasTab('sheet') },
  { label: 'Voir l’historique du projet', words: 'historique journal modifie qui quand trace', tab: hasTab('history') },
  { label: 'Restaurer un élément supprimé', words: 'restaurer supprime corbeille efface recuperer', tab: hasTab('tab:trash') },
  { label: 'Importer dans ce projet', words: 'importer import excel csv tableur fichier', tab: hasTab('tab:imports') },
];

/** Gestes nommés de l'application. */
export const APP_GESTURES: readonly AppGesture[] = [
  { label: 'Créer un projet', words: 'creer nouveau projet demarrer', entry: 'shell:projects' },
  { label: 'Dupliquer un projet', words: 'dupliquer copier recopier modele projet', entry: 'shell:projects' },
  { label: 'Faire ou restaurer une sauvegarde', words: 'sauvegarde sauvegarder copie restaurer backup perdre', entry: 'backup' },
  { label: 'Brancher l’assistant IA', words: 'ia assistant claude chatgpt openai ollama cle brancher intelligence artificielle', entry: 'providers' },
  { label: 'Poser une question à l’assistant', words: 'assistant ia question demander claude chatgpt', entry: 'assistant-ia' },
  { label: 'Changer l’apparence (clair, sombre)', words: 'apparence theme sombre clair couleur police taille texte caractere police grand taille ecran', entry: 'apparence' },
  { label: 'Changer le raccourci qui ajoute une tâche', words: 'raccourci clavier touches ajouter tache ajout rapide couper', entry: 'quick-add' },
  { label: 'Mes jours de travail et absences', words: 'jours travail conges vacances absence ferie temps partiel retard compter', entry: 'workdays' },
  { label: 'Créer ou modifier une méthode', words: 'methode statut workflow type champ studio', entry: 'studio' },
  { label: 'Créer ou retrouver un modèle', words: 'modele gabarit creer word excel powerpoint message mail projet tache page schema rapport sondage importer exporter version', entry: 'studio-home' },
  { label: 'Modèles de documents', words: 'modele document gabarit word note exemple fichier', entry: 'documents' },
  { label: 'Importer un fichier (Excel, MS Project)', words: 'importer import excel csv ms project mpp tableur', entry: 'imports' },
  { label: 'Travailler en équipe : créer ou rejoindre', words: 'equipe creer rejoindre inviter code recu membre collegue plusieurs travailler ensemble', entry: 'team' },
  { label: 'Partager un projet avec l’équipe', words: 'partager ouvrir acces collegue inviter ensemble', entry: 'team' },
  { label: 'Partager un projet par fichier', words: 'partager envoyer echanger fichier poste copie', entry: 'sharing' },
  { label: 'Voir toutes les réunions', words: 'reunions toutes agenda calendrier', entry: 'shell:meetings' },
  { label: 'Voir mon travail du jour', words: 'mon travail jour aujourd hui taches retard bloque', entry: 'shell:my-work' },
  { label: 'Voir le portefeuille de projets', words: 'portefeuille projets synthese vue ensemble meteo', entry: 'portfolio' },
  { label: 'Voir la charge de travail', words: 'charge surcharge disponibilite capacite personne partagee', entry: 'portfolio' },
  { label: 'Voir qui fait quoi (rapport)', words: 'qui fait quoi responsable repartition personne rapport', entry: 'reports' },
  { label: 'Changer le mot de passe de l’Espace de travail', words: 'changer mot passe modifier chiffrement cle secours', entry: 'vault' },
  { label: 'Gérer les mots de passe (coffre)', words: 'coffre mot passe secret identifiant', entry: 'vault' },
  { label: 'S’identifier auprès du proxy du réseau', words: 'proxy reseau identification identifiant mot passe internet bloque', entry: 'vault' },
  { label: 'Mettre à jour l’application', words: 'mise jour version update nouveaute', entry: 'updates' },
  { label: 'Brancher un connecteur (GLPI, Microsoft 365…)', words: 'connecteur glpi microsoft 365 teams outlook sharepoint planner', entry: 'connectors' },
];

/** Mots ignorés dans la saisie : on écrit une phrase, pas des mots clés. */
const STOP = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'a', 'au', 'aux', 'et', 'ou', 'en', 'dans', 'sur', 'pour', 'je', 'veux', 'voudrais', 'comment', 'mon', 'ma', 'mes', 'ce', 'cette', 'faire', 'vers', 'par', 'avec', 'qui', 'que', 'quoi']);

/** Mots vides qui disent quand même quelque chose quand la saisie n'a qu'eux (UX-05). */
const QUESTION = new Set(['qui', 'quoi']);

const wordsOf = (text: string) => searchFold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 0);
const singular = (w: string) => (w.length > 3 && (w.endsWith('s') || w.endsWith('x')) ? w.slice(0, -1) : w);

/** Mots utiles d'une saisie (pliés, sans mots vides, au singulier) ; rien que des mots vides (« qui fait quoi ») : ils comptent tous. */
export function queryWords(query: string): string[] {
  const all = wordsOf(query);
  const useful = all.filter((w) => !STOP.has(w));
  return (useful.length > 0 ? useful : all.filter((w) => QUESTION.has(w))).map(singular);
}

/** 2 : tous les mots dans le nom ; 1 : tous trouvés (nom, espace ou mots voisins) ; 0 : non retenu. */
function score(words: readonly string[], label: string, extra: string): number {
  if (words.length === 0) return 0;
  const inLabel = wordsOf(label).map(singular);
  const all = [...inLabel, ...wordsOf(extra).map(singular)];
  const hit = (pool: readonly string[]) => words.every((w) => pool.some((p) => p.startsWith(w)));
  if (hit(inLabel)) return 2;
  return hit(all) ? 1 : 0;
}

interface ProjectPlace {
  nav: CurrentProjectNav;
  has(tab: string): boolean;
  routeOf(tab: string): Route;
  whereOf(tab: string): string;
}

/** Où se trouve chaque rubrique d'un projet, et la route qui y mène. */
function placesOf(nav: CurrentProjectNav): ProjectPlace {
  const spaces = new Map(nav.groups.flatMap((g) => g.tabs.map((t) => [t.key, { space: g.label, tab: t.label }] as const)));
  return {
    nav,
    has: (tab) => spaces.has(tab),
    routeOf: (tab) => ({ kind: 'project', projectId: nav.projectId, tab }),
    whereOf: (tab) => {
      const at = spaces.get(tab)!;
      return at.space === at.tab ? `Projet « ${nav.projectName} » › ${at.space}` : `Projet « ${nav.projectName} » › ${at.space} › ${at.tab}`;
    },
  };
}

/** Gestes nommés d'un ou de plusieurs projets ; un même geste est proposé dans chaque projet avant le geste suivant. */
function addProjectGestures(places: readonly ProjectPlace[], add: (g: Gesture, s: number) => void, words: readonly string[]): void {
  for (const g of PROJECT_GESTURES)
    for (const p of places) {
      const tab = g.tab(p.nav.groups);
      if (tab && p.has(tab)) add({ id: `projet:${p.nav.projectId}:${g.label}`, label: g.label, where: p.whereOf(tab), route: p.routeOf(tab) }, score(words, g.label, g.words));
    }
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

  const project = sources.project;
  if (project) {
    const place = placesOf(project);
    addProjectGestures([place], add, words);
    for (const group of project.groups)
      for (const t of group.tabs) add({ id: `rubrique:${t.key}`, label: `Ouvrir « ${t.label} »`, where: place.whereOf(t.key), route: place.routeOf(t.key) }, score(words, t.label, group.label));
  }

  const entries = new Map(sources.entries.map((e) => [e.key, e.label]));
  const partOf = (key: string) => spaceDef(spaceOfEntry(key)).label;
  const appWhere = (key: string) => `${partOf(key)} › ${entries.get(key)}`;
  for (const g of APP_GESTURES) {
    if (!entries.has(g.entry)) continue;
    add({ id: `appli:${g.label}`, label: g.label, where: appWhere(g.entry), route: sources.routeOf(g.entry) }, score(words, g.label, g.words));
  }
  for (const e of sources.entries) {
    // Une page sans entrée de menu s'ouvre depuis la sienne : seuls les gestes nommés y mènent.
    if (isInnerPage(e.key)) continue;
    // L'Aide n'appartient à aucune partie : elle est proposée à part, avec ses mots voisins (NOV-16).
    if (e.key === HELP_ENTRY) {
      add({ id: `section:${e.key}`, label: `Ouvrir « ${e.label} »`, where: e.label, route: sources.routeOf(e.key) }, score(words, e.label, HELP_WORDS));
      continue;
    }
    add({ id: `section:${e.key}`, label: `Ouvrir « ${e.label} »`, where: partOf(e.key), route: sources.routeOf(e.key) }, score(words, e.label, partOf(e.key)));
  }
  // UX-01 (D-640) : hors d'un projet, les mêmes gestes dans les derniers projets ouverts, après ceux de l'application.
  if (!project) addProjectGestures((sources.recents ?? []).map(placesOf), add, words);
  // NOV-02 : fiches « Comment faire… » de l'Aide, après les gestes qui mènent directement à l'écran (score plafonné à 1).
  if (entries.has(HELP_ENTRY)) {
    for (const t of HOW_TO) {
      add(
        { id: `aide:${t.id}`, label: `Aide : ${t.title}`, where: `${entries.get(HELP_ENTRY)} › Comment faire…`, route: sources.routeOf(HELP_ENTRY), helpTopic: t.id },
        Math.min(1, score(words, t.title, t.words)),
      );
    }
  }

  return found
    .sort((a, b) => b.score - a.score || a.rank - b.rank)
    .slice(0, max)
    .map(({ id, label, where, route, helpTopic }) => ({ id, label, where, route, ...(helpTopic ? { helpTopic } : {}) }));
}
