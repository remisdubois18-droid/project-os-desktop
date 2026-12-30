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
 * avant ceux trouvés par un mot voisin. Aucun geste ne répond à tous les mots (D-812) : les plus proches sont proposés, marqués `close`.
 */
import { searchFold } from '../../../core/domain/search-text';
import { queryWords, singular, wordsOf } from '../../../core/ui/request-words';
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
  /** Une partie seulement des mots est reconnue (D-812) : l'écran le dit. */
  close?: true;
  /** Fenêtre ou panneau à ouvrir au lieu de suivre la route (D-812). */
  action?: GestureAction;
}

/** « Ajouter une rubrique » du projet affiché, une rubrique déjà cochée ou non ; réglages du panneau « Rappels ». */
export type GestureAction = { kind: 'add-space'; space?: string } | { kind: 'reminder-settings' };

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
  /** Rubrique à ajouter quand le projet ne l'a pas (clé de `PROJECT_SPACES`, `SPACE_NAMES` ci-dessous). */
  space?: keyof typeof SPACE_NAMES;
}

/** Noms des rubriques proposées à l'ajout (D-783) ; recopiés pour ne pas charger les méthodes fournies ici, un essai les compare au catalogue. */
export const SPACE_NAMES = {
  budget: 'Budget',
  workload: 'Temps et charge',
  procurement: 'Marchés et achats',
  income: 'Argent à recevoir',
  documents: 'Documents',
  quality: 'Recette',
  visits: 'Réserves et visites',
  sitelog: 'Journal de chantier',
  deliverables: 'Suivi des livrables',
  changes: 'Suivi des changements',
  risks: 'Risques',
  problems: 'Problèmes',
  assumptions: 'Hypothèses',
  decisions: 'Registre des décisions',
  meetings: 'Réunions',
  stakeholders: 'Parties prenantes',
  rollout: 'Déploiement',
  runsheets: 'Déroulés',
  bookings: 'Matériel et salles',
  compliance: 'Exigences et preuves',
  training: 'Formations',
  guests: 'Invités et programme',
  followups: 'Suites du projet',
} as const;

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
  { label: 'Ajouter un risque', words: 'risque menace danger raid matrice criticite', tab: hasTab('tab:raid'), space: 'risks' },
  { label: 'Signaler un problème', words: 'probleme incident blocage raid bloque', tab: hasTab('tab:raid'), space: 'problems' },
  { label: 'Noter une hypothèse', words: 'hypothese supposition incertitude verifier raid', tab: hasTab('tab:raid'), space: 'assumptions' },
  { label: 'Enregistrer une décision', words: 'decision decider arbitrage arbitrer registre', tab: firstOf('tab:decisions', 'view:decisions'), space: 'decisions' },
  { label: 'Demander un changement', words: 'changement demande impact derive avenant', tab: firstOf('view:changements', 'tab:changes'), space: 'changes' },
  { label: 'Planifier une réunion', words: 'reunion comite copil ordre jour convoquer compte rendu proces verbal rendez vous invitation inviter', tab: hasTab('tab:meetings'), space: 'meetings' },
  { label: 'Exporter vers MS Project', words: 'ms microsoft project mpp mpx xml exporter planning', tab: viewIn('planning') },
  { label: 'Voir le Gantt et ajuster les dates', words: 'gantt diagramme planning dates frise decaler retard changer date tache echeance delai duree calendrier', tab: viewIn('planning') },
  { label: 'Recalculer le planning, chemin critique', words: 'recalculer chemin critique marge planning', tab: viewIn('planning') },
  { label: 'Enregistrer une référence du planning', words: 'reference baseline ecart comparer planning initial', tab: hasTab('baselines') },
  { label: 'Décider un jalon, passer à l’étape suivante', words: 'jalon etape phase valider passage go', tab: hasTab('phases') },
  { label: 'Ajouter une dépendance', words: 'dependance lien predecesseur successeur', tab: hasTab('tab:dependencies') },
  { label: 'Voir la charge des personnes', words: 'charge surcharge disponibilite capacite ressource personne equipe plan surcharge qui trop travail', tab: firstOf('tab:workload', 'tab:resources'), space: 'workload' },
  { label: 'Ajouter une action', words: 'action tache todo nouvelle creer faire travail ajouter', tab: firstIn('taches') },
  { label: 'Déplacer une carte du Kanban', words: 'kanban carte colonne tableau changer statut avancer bloque', tab: (groups) => groups.find((g) => g.key === 'taches')?.tabs.find((t) => searchFold(t.label).includes('kanban') || searchFold(t.label).includes('tableau'))?.key },
  { label: 'Préparer un point d’avancement', words: 'point avancement rapport meteo statut reporting flash', tab: hasTab('tab:reports') },
  { label: 'Ajouter une ligne budgétaire', words: 'budget cout depense montant argent euros enveloppe noter prix', tab: hasTab('tab:finance'), space: 'budget' },
  { label: 'Suivre un marché, un devis ou une commande', words: 'marche achat commande devis facture fournisseur', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Recevoir une livraison ou remettre du matériel', words: 'reception bon livraison materiel numero serie garantie stock', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Payer une facture', words: 'paiement echeance bon a payer acompte retenue garantie penalite', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Suivre une subvention ou l’argent d’un client', words: 'subvention financement financeur client facture versement recette argent recevoir encaisser justificatif prix journee', tab: hasTab('tab:income'), space: 'income' },
  { label: 'Comparer les offres reçues', words: 'offre devis comparer comparaison choisir fournisseur matrice notes criteres prix', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Ajouter une partie prenante', words: 'partie prenante acteur influence interet raci role responsabilite', tab: hasTab('tab:stakeholders'), space: 'stakeholders' },
  { label: 'Envoyer une communication', words: 'communication informer message annonce plan', tab: hasTab('tab:communications') },
  { label: 'Lancer un sondage', words: 'sondage enquete avis vote satisfaction', tab: hasTab('tab:surveys') },
  { label: 'Saisir les temps passés', words: 'temps passe heure jour feuille pointer pointage saisir mes heures minuteur noter ajouter', tab: hasTab('tab:timesheets'), space: 'workload' },
  { label: 'Préparer la recette', words: 'recette test cas anomalie reserve campagne', tab: hasTab('tab:quality'), space: 'quality' },
  { label: 'Ajouter ou générer un document', words: 'document fichier piece generer note cadrage livrable rediger modele word pdf', tab: hasTab('tab:documents'), space: 'documents' },
  { label: 'Remettre ou valider un livrable', words: 'livrable remettre remise valider validation refuser acceptation reserve critere', tab: hasTab('tab:deliverables'), space: 'deliverables' },
  { label: 'Suivre un déploiement par vagues', words: 'deploiement deployer vague site poste service migration inventaire installation etape', tab: hasTab('tab:rollout'), space: 'rollout' },
  { label: 'Suivre une exigence, une preuve ou une assurance', words: 'exigence preuve conformite certificat attestation assurance habilitation validite echeance controle renouveler norme', tab: hasTab('tab:compliance'), space: 'compliance' },
  { label: 'Inscrire des personnes à une formation', words: 'formation former session inscription inscrire place presence emargement personne formee', tab: hasTab('tab:training'), space: 'training' },
  { label: 'Préparer le programme et inviter des personnes', words: 'programme evenement salle horaire grille invite invitation inviter reponse accueil arrivee convier ceremonie inauguration', tab: hasTab('tab:guests'), space: 'guests' },
  { label: 'Noter ou lever une réserve', words: 'reserve lever levee defaut malfacon chantier travaux visite compte rendu photo plan entreprise', tab: hasTab('tab:visits'), space: 'visits' },
  { label: 'Noter la journée du chantier', words: 'journal chantier travaux meteo pluie intemperie effectif entreprise personne livraison incident jour quotidien', tab: hasTab('tab:sitelog'), space: 'sitelog' },
  { label: 'Suivre ce qui reste après la clôture', words: 'suite cloture garantie contrat preavis resultat mesurer apres', tab: hasTab('tab:followups'), space: 'followups' },
  { label: 'Préparer une mise en production', words: 'mise production bascule mep deploiement garantie', tab: (groups) => groups.flatMap((g) => g.tabs).find((t) => searchFold(t.label).includes('mise') && searchFold(t.label).includes('production'))?.key },
  { label: 'Dérouler une opération heure par heure', words: 'deroule heure bascule coupure evenement operation etape minute retour arriere repetition', tab: hasTab('tab:runsheets'), space: 'runsheets' },
  { label: 'Modifier la fiche du projet', words: 'fiche cadrage objectifs perimetre contexte description modifier', tab: hasTab('sheet') },
  { label: 'Clôturer le projet', words: 'cloturer cloture fermer terminer fin projet bilan clore archiver', tab: hasTab('sheet') },
  { label: 'Archiver ou supprimer le projet', words: 'archiver supprimer effacer retirer corbeille clore', tab: hasTab('sheet') },
  { label: 'Voir l’historique du projet', words: 'historique journal modifie qui quand trace', tab: hasTab('history') },
  { label: 'Restaurer un élément supprimé', words: 'restaurer supprime corbeille efface recuperer', tab: hasTab('tab:trash') },
  { label: 'Imprimer ou exporter le planning', words: 'imprimer impression papier pdf excel ms project gantt frise', tab: viewIn('planning') },
  { label: 'Imprimer ou exporter le tableau de bord', words: 'imprimer impression papier pdf excel projet synthese', tab: hasTab('cockpit') },
  { label: 'Exporter la liste des tâches', words: 'excel tableur csv action imprimer pdf', tab: firstIn('taches') },
  { label: 'Dessiner un schéma ou un organigramme', words: 'faire creer dessin procedure carte idees mentale tableau blanc logigramme diagramme organisation', tab: hasTab('tab:diagrams') },
  { label: 'Automatiser un geste répété', words: 'automatisme automatique regle declencher', tab: hasTab('tab:flows') },
  { label: 'Préparer un formulaire', words: 'formulaire questionnaire demande creer envoyer remplir', tab: hasTab('tab:forms') },
  { label: 'Réserver une salle ou du matériel', words: 'reservation reserver salle materiel vehicule pret emprunter', tab: hasTab('tab:bookings'), space: 'bookings' },
  { label: 'Changer la version de la méthode du projet', words: 'methode version nouvelle passer mettre jour migrer', tab: hasTab('sheet') },
  { label: 'Importer dans ce projet', words: 'importer import excel csv tableur fichier', tab: hasTab('tab:imports') },
];

/** Geste d'un projet qui ouvre une fenêtre et non une rubrique : seulement dans le projet affiché, quand la personne peut changer sa méthode. */
const ADD_SPACE = { label: 'Ajouter une rubrique au projet', words: 'rubrique onglet menu manque espace module activer' };

/** Réglages du panneau « Rappels », présent sur tout écran. */
const REMINDER_SETTINGS = { label: 'Régler les rappels', words: 'rappel notification alerte prevenir heure frequence reglage bureau' };

/** Gestes nommés de l'application. */
export const APP_GESTURES: readonly AppGesture[] = [
  { label: 'Créer un projet', words: 'creer nouveau projet demarrer', entry: 'shell:projects' },
  { label: 'Dupliquer un projet', words: 'dupliquer copier recopier modele projet', entry: 'shell:projects' },
  { label: 'Voir ce qui est en retard ou bloqué', words: 'retard tache bloque depasse urgent echeance aujourd hui', entry: 'shell:my-work' },
  { label: 'Chercher parmi les tâches de tous les projets', words: 'toute tache action tous projet kanban calendrier planning filtrer retard bloque', entry: 'all-tasks' },
  { label: 'Voir les risques de tous les projets', words: 'risque probleme tous projet', entry: 'all-risks' },
  { label: 'Ajouter une personne', words: 'personne collegue contact membre annuaire nouvelle fiche competence', entry: 'people' },
  { label: 'Réserver une salle ou du matériel', words: 'reservation salle materiel vehicule pret emprunter', entry: 'bookings' },
  { label: 'Ajouter un champ à une fiche', words: 'champ methode colonne information personnaliser propriete', entry: 'studio' },
  { label: 'Faire ou restaurer une sauvegarde', words: 'sauvegarde sauvegarder copie restaurer backup perdre', entry: 'backup' },
  { label: 'Brancher l’assistant IA', words: 'ia assistant claude chatgpt openai ollama cle brancher intelligence artificielle', entry: 'providers' },
  { label: 'Poser une question à l’assistant', words: 'assistant ia question demander claude chatgpt', entry: 'assistant-ia' },
  { label: 'Changer l’apparence (clair, sombre)', words: 'apparence theme sombre clair couleur police taille texte caractere police grand taille ecran mode nuit noir contraste', entry: 'apparence' },
  { label: 'Changer le menu de gauche', words: 'menu presentation groupe complet liste courte deux colonne barre lateral navigation changer', entry: 'apparence' },
  { label: 'Changer le raccourci qui ajoute une tâche', words: 'raccourci clavier touches ajouter tache ajout rapide couper', entry: 'quick-add' },
  { label: 'Mes jours de travail et absences', words: 'jours travail conges vacances absence ferie temps partiel retard compter regler', entry: 'workdays' },
  { label: 'Créer ou modifier une méthode', words: 'methode statut workflow type champ studio ajouter colonne personnaliser', entry: 'studio' },
  { label: 'Créer ou retrouver un modèle', words: 'modele gabarit creer word excel powerpoint message mail projet tache page schema rapport sondage importer exporter version', entry: 'studio-home' },
  { label: 'Modèles de documents', words: 'modele document gabarit word note exemple fichier', entry: 'documents' },
  { label: 'Importer un fichier (Excel, MS Project)', words: 'importer import excel csv ms project mpp tableur', entry: 'imports' },
  { label: 'Travailler en équipe : créer ou rejoindre', words: 'equipe creer rejoindre inviter code recu membre collegue plusieurs travailler ensemble', entry: 'team' },
  { label: 'Partager un projet avec l’équipe', words: 'partager ouvrir acces collegue inviter ensemble', entry: 'team' },
  { label: 'Partager un projet par fichier', words: 'partager envoyer echanger fichier poste copie', entry: 'sharing' },
  { label: 'Voir toutes les réunions', words: 'reunions toutes agenda calendrier', entry: 'shell:meetings' },
  { label: 'Voir mon travail du jour', words: 'mon travail jour aujourd hui taches retard bloque echeance delai semaine', entry: 'shell:my-work' },
  { label: 'Voir le portefeuille de projets', words: 'portefeuille projets synthese vue ensemble meteo', entry: 'portfolio' },
  { label: 'Voir la charge de travail', words: 'charge surcharge disponibilite capacite personne partagee trop', entry: 'portfolio' },
  { label: 'Voir qui fait quoi (rapport)', words: 'qui fait quoi responsable repartition personne rapport', entry: 'reports' },
  { label: 'Changer le mot de passe de l’Espace de travail', words: 'changer mot passe modifier chiffrement cle secours', entry: 'vault' },
  { label: 'Retrouver ou refaire la clé de secours', words: 'cle secours feuille recuperation oublie perdu mot passe imprimer', entry: 'vault' },
  { label: 'Gérer les mots de passe (coffre)', words: 'coffre mot passe secret identifiant', entry: 'vault' },
  { label: 'S’identifier auprès du proxy du réseau', words: 'proxy reseau identification identifiant mot passe internet bloque', entry: 'vault' },
  { label: 'Mettre à jour l’application', words: 'mise jour version update nouveaute', entry: 'updates' },
  { label: 'Brancher un connecteur (GLPI, Microsoft 365…)', words: 'connecteur glpi microsoft 365 teams outlook sharepoint planner', entry: 'connectors' },
];

/** Mots trop courants pour dire à eux seuls ce que la personne cherche (D-812) : ils ne suffisent pas à un geste « au plus proche ». */
const COMMON = new Set(
  ['ajouter', 'creer', 'nouveau', 'nouvelle', 'modifier', 'changer', 'voir', 'ouvrir', 'mettre', 'regler', 'gerer', 'trouver', 'retrouver', 'chercher', 'noter', 'suivre', 'preparer', 'projet', 'application', 'tout', 'toute', 'tous', 'nom', 'liste', 'jour', 'plan'].map(singular),
);

/** 2 : tous les mots dans le nom ; 1 : tous trouvés (nom, espace ou mots voisins) ; 0 : non retenu. */
function score(words: readonly string[], label: string, extra: string): number {
  if (words.length === 0) return 0;
  const inLabel = wordsOf(label).map(singular);
  const all = [...inLabel, ...wordsOf(extra).map(singular)];
  const hit = (pool: readonly string[]) => words.every((w) => pool.some((p) => p.startsWith(w)));
  if (hit(inLabel)) return 2;
  return hit(all) ? 1 : 0;
}

/** Part reconnue d'une saisie dont un mot au moins ne l'est pas : 2 par mot du nom, 1 par mot voisin ; 0 quand seuls des mots courants le sont. */
function partial(words: readonly string[], label: string, extra: string): number {
  const inLabel = wordsOf(label).map(singular);
  const around = wordsOf(extra).map(singular);
  const known = words.map((w) => (w.length < 3 ? 0 : inLabel.some((p) => p.startsWith(w)) ? 2 : around.some((p) => p.startsWith(w)) ? 1 : 0));
  return known.some((n, i) => n > 0 && !COMMON.has(words[i]!)) ? known.reduce<number>((sum, n) => sum + n, 0) : 0;
}

type Score = (words: readonly string[], label: string, extra: string) => number;

/** Au plus ce nombre de gestes « au plus proche » : une aide, pas une liste. */
const CLOSE_MAX = 4;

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

/** Rubrique où mène un geste ; aucune quand RAID est là sans le type qu'il demande. */
const tabOf = (g: ProjectGesture, nav: CurrentProjectNav) => (nav.raidMissing?.some((part) => part === g.space) ? undefined : g.tab(nav.groups));

/** Gestes nommés d'un ou de plusieurs projets ; un même geste est proposé dans chaque projet avant le geste suivant. */
function addProjectGestures(places: readonly ProjectPlace[], add: (g: Gesture, s: number) => void, words: readonly string[], score: Score): void {
  for (const g of PROJECT_GESTURES)
    for (const p of places) {
      const tab = tabOf(g, p.nav);
      if (tab && p.has(tab)) add({ id: `projet:${p.nav.projectId}:${g.label}`, label: g.label, where: p.whereOf(tab), route: p.routeOf(tab) }, score(words, g.label, g.words));
    }
}

/** Rubriques que le projet affiché n'a pas et que la saisie demande : « Ajouter la rubrique « Budget » » (D-812). */
function addMissingSpaces(place: ProjectPlace, add: (g: Gesture, s: number) => void, words: readonly string[], score: Score): void {
  const { nav } = place;
  if (!nav.addSpace) return;
  const where = `Projet « ${nav.projectName} » › Ajouter une rubrique…`;
  const route: Route = { kind: 'project', projectId: nav.projectId };
  add({ id: 'projet:rubrique', label: ADD_SPACE.label, where, route, action: { kind: 'add-space' } }, score(words, ADD_SPACE.label, ADD_SPACE.words));
  const best = new Map<keyof typeof SPACE_NAMES, number>();
  for (const g of PROJECT_GESTURES) {
    if (!g.space || tabOf(g, nav)) continue;
    best.set(g.space, Math.max(best.get(g.space) ?? 0, score(words, g.label, g.words)));
  }
  for (const [space, s] of best) add({ id: `projet:rubrique:${space}`, label: `Ajouter la rubrique « ${SPACE_NAMES[space]} »`, where, route, action: { kind: 'add-space', space } }, s);
}

/** Gestes qui répondent à la saisie, les plus proches d'abord, `max` au plus ; aucun ne répond à tous les mots : les plus proches, marqués `close`. */
export function findGestures(query: string, sources: GestureSources, max = 6): Gesture[] {
  const words = queryWords(query);
  if (words.length === 0 || words.every((w) => w.length < 2)) return [];
  const exact = gather(words, sources, score).slice(0, max);
  if (exact.length > 0 || words.length < 2) return exact;
  return gather(words, sources, partial).slice(0, Math.min(max, CLOSE_MAX)).map((g) => ({ ...g, close: true as const }));
}

function gather(words: readonly string[], sources: GestureSources, score: Score): Gesture[] {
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
    addProjectGestures([place], add, words, score);
    addMissingSpaces(place, add, words, score);
    for (const group of project.groups)
      for (const t of group.tabs) add({ id: `rubrique:${t.key}`, label: `Ouvrir « ${t.label} »`, where: place.whereOf(t.key), route: place.routeOf(t.key) }, score(words, t.label, t.aliases ? `${group.label} ${t.aliases}` : group.label));
  }

  const entries = new Map(sources.entries.map((e) => [e.key, e.label]));
  const partOf = (key: string) => spaceDef(spaceOfEntry(key)).label;
  const appWhere = (key: string) => `${partOf(key)} › ${entries.get(key)}`;
  for (const g of APP_GESTURES) {
    if (!entries.has(g.entry)) continue;
    add({ id: `appli:${g.label}`, label: g.label, where: appWhere(g.entry), route: sources.routeOf(g.entry) }, score(words, g.label, g.words));
  }
  add({ id: 'appli:rappels', label: REMINDER_SETTINGS.label, where: 'Rappels', route: sources.routeOf('shell:my-work'), action: { kind: 'reminder-settings' } }, score(words, REMINDER_SETTINGS.label, REMINDER_SETTINGS.words));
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
  if (!project) addProjectGestures((sources.recents ?? []).map(placesOf), add, words, score);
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
    .map(({ id, label, where, route, helpTopic, action }) => ({ id, label, where, route, ...(helpTopic ? { helpTopic } : {}), ...(action ? { action } : {}) }));
}
