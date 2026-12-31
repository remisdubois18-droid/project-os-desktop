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
  /** Version qui l'a apporté, quand elle est récente (D-1415). */
  since?: string;
}

/** Gestes du cadre, sans page à eux : la fenêtre des favoris, le verrouillage, la fermeture de l'Espace de travail (D-1288). */
export type FrameAct = 'favorites' | 'beside' | 'back' | 'lock' | 'leave';

/** Bouton de la page ouverte (`page-acts.ts`) ; « Ajouter une rubrique » du projet affiché, une rubrique déjà cochée ou non ; réglages du panneau « Rappels » ; nouveautés de l'Aide ; ajout d'un élément dans la rubrique de la route (D-1506). */
export type GestureAction = { kind: 'add-space'; space?: string } | { kind: 'reminder-settings' } | { kind: 'news' } | { kind: 'functions' } | { kind: 'frame'; act: FrameAct } | { kind: 'page'; name: string } | { kind: 'add-item'; projectId: string; typeKey: string };

/** Clé de l'entrée « Aide » du menu. */
const HELP_ENTRY = 'shell:help';
/** NOV-16 (audit du 21/12/2026) : « aide » et ses voisins mènent à l'Aide. */
const HELP_WORDS = 'aide help guide mode emploi question tutoriel';

export interface GestureSources {
  /** Rubriques de l'application présentes (clé, nom), comme le menu les montre. */
  entries: readonly { key: string; label: string }[];
  /** Projet affiché et ses espaces ; `null` hors d'un projet. */
  project: CurrentProjectNav | null;
  /** Derniers projets ouverts, lus seulement hors d'un projet (`features/projects/recent-projects.ts`). */
  recents?: readonly CurrentProjectNav[];
  /** Gestes du cadre possibles ici (« Verrouiller » demande un mot de passe). */
  acts?: readonly FrameAct[];
  /** Route d'une rubrique de l'application (celle du menu). */
  routeOf(key: string): Route;
}

type ProjectTabs = CurrentProjectNav['groups'][number]['tabs'];

/**
 * Phrases qu'on écrit pour ce geste (UXE-25), séparées par « | » : elles le mettent en tête, avant les gestes dont
 * le nom contient un des mots. Une phrase de plusieurs mots vaut dans une saisie plus longue ; un mot seul doit être toute la saisie.
 */
interface Asked {
  asked?: string;
}

interface ProjectGesture extends Asked {
  label: string;
  words: string;
  /** Rubrique du projet qui porte le geste, choisie parmi celles du projet ; `undefined` : geste absent ici. */
  tab(groups: CurrentProjectNav['groups']): string | undefined;
  /** Rubrique à ajouter quand le projet ne l'a pas (clé de `PROJECT_SPACES`, `SPACE_NAMES` ci-dessous). */
  space?: keyof typeof SPACE_NAMES;
  /** Ouvre aussi la fenêtre d'ajout du type que montre la rubrique (D-1506). */
  adds?: true;
  /** Rubrique de l'application où la fonction se prépare, tant qu'aucun projet ne la montre. */
  before?: string;
  /** Fonction nouvelle dans cette version : un point la signale dans le menu (D-1415). À donner aux seules fonctions qu'il faut voir. */
  since?: string;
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

interface AppGesture extends Asked {
  label: string;
  words: string;
  /** Rubrique de l'application qui porte le geste. */
  entry: string;
  /** Comme pour un geste de projet. */
  since?: string;
}

/** Rubrique d'un module, ou affichage d'une autre rubrique (« Lissage » dans « Charge », D-1510). */
const hasTab = (key: string) => (groups: CurrentProjectNav['groups']) =>
  groups.some((g) => g.tabs.some((t) => t.key === key || (key.startsWith('tab:') && t.views?.some((v) => v.key === key)))) ? key : undefined;
const firstOf = (...keys: string[]) => (groups: CurrentProjectNav['groups']) => keys.map((k) => hasTab(k)(groups)).find((k) => k !== undefined);
/** Première vue de la méthode rangée dans un espace (frise et Gantt : espace « Planning »). */
const viewIn = (space: string) => (groups: CurrentProjectNav['groups']) => groups.find((g) => g.key === space)?.tabs.find((t: ProjectTabs[number]) => t.key.startsWith('view:'))?.key;
/**
 * Vue du travail courant sous cette forme (D-1506) : la liste des actions de la méthode, jamais la première rubrique de « Tâches », qui peut
 * montrer des lots, des exigences ou un carnet de produit. Sans liste, le Kanban ; une copie partielle ou un projet sans action : la
 * première rubrique.
 */
const workIn = (view: 'list' | 'kanban' | 'calendar') => (groups: CurrentProjectNav['groups']) => {
  const tabs = groups.find((g) => g.key === 'taches')?.tabs ?? [];
  const at = (kind: string) => tabs.find((t) => t.work?.view === kind)?.key;
  return view === 'list' ? (at('list') ?? at('kanban') ?? tabs[0]?.key) : at(view);
};

/** Gestes nommés d'un projet : ce qu'une personne habituée tape pour y aller tout de suite. */
export const PROJECT_GESTURES: readonly ProjectGesture[] = [
  { label: 'Ajouter un risque', words: 'risque menace danger raid matrice criticite', tab: hasTab('tab:raid'), space: 'risks' },
  { label: 'Signaler un problème', words: 'probleme incident blocage raid bloque', tab: hasTab('tab:raid'), space: 'problems' },
  { label: 'Noter une hypothèse', words: 'hypothese supposition incertitude verifier raid', tab: hasTab('tab:raid'), space: 'assumptions' },
  { label: 'Enregistrer une décision', words: 'decision decider arbitrage arbitrer registre', tab: firstOf('tab:decisions', 'view:decisions'), space: 'decisions' },
  { label: 'Demander un changement', words: 'changement demande impact derive avenant', tab: firstOf('view:changements', 'tab:changes'), space: 'changes' },
  { label: 'Planifier une réunion', words: 'reunion comite copil ordre jour convoquer compte rendu proces verbal rendez vous invitation inviter', asked: 'inviter quelqu’un|inviter une personne', tab: hasTab('tab:meetings'), space: 'meetings' },
  { label: 'Enregistrer le son d’une réunion', words: 'micro microphone audio parole voix transcrire transcription compte rendu', asked: 'enregistrer une réunion|enregistrer la réunion|enregistrer réunion', tab: hasTab('tab:meetings'), space: 'meetings' },
  { label: 'Exporter vers MS Project', words: 'ms microsoft project mpp mpx xml exporter planning', tab: viewIn('planning') },
  { label: 'Voir le Gantt et ajuster les dates', words: 'gantt diagramme planning dates frise decaler retard changer date tache echeance delai duree calendrier', asked: 'plan', tab: viewIn('planning') },
  { label: 'Recalculer le planning, chemin critique', words: 'recalculer chemin critique marge planning', tab: viewIn('planning') },
  { label: 'Enregistrer une référence du planning', words: 'reference baseline ecart comparer planning initial', tab: hasTab('baselines') },
  { label: 'Décider un jalon, passer à l’étape suivante', words: 'jalon etape phase valider passage go', tab: hasTab('phases') },
  { label: 'Ajouter une dépendance', words: 'dependance lien predecesseur successeur', tab: hasTab('tab:dependencies') },
  { label: 'Voir la charge des personnes', words: 'charge surcharge disponibilite capacite ressource personne equipe plan surcharge qui trop travail', tab: firstOf('tab:workload', 'tab:resources'), space: 'workload' },
  { label: 'Partager une tâche entre plusieurs personnes', words: 'affecter affectation ressource part pourcentage personne taux cout', tab: hasTab('tab:resources') },
  { label: 'Lisser la charge des personnes', words: 'lissage lisser niveler surcharge decaler repartir', tab: hasTab('tab:leveling') },
  { label: 'Ajouter une tâche (une action)', words: 'action tache todo nouvelle creer faire travail ajouter', tab: workIn('list'), adds: true },
  { label: 'Déplacer une carte du Kanban', words: 'kanban carte colonne tableau changer statut avancer bloque', tab: (groups) => workIn('kanban')(groups) ?? groups.find((g) => g.key === 'taches')?.tabs.find((t) => searchFold(t.label).includes('kanban') || searchFold(t.label).includes('tableau'))?.key },
  { label: 'Préparer un point d’avancement', words: 'point avancement rapport meteo statut reporting flash', tab: hasTab('tab:reports') },
  { label: 'Faire une analyse (SWOT, Pareto, Ishikawa…)', words: 'analyse swot force faiblesse pareto cause ishikawa matrice opportunite diagnostic', tab: hasTab('tab:analyses') },
  { label: 'Ajouter une ligne budgétaire', words: 'budget cout depense montant argent euros enveloppe noter prix', tab: hasTab('tab:finance'), space: 'budget' },
  { label: 'Suivre un marché, un devis ou une commande', words: 'marche achat commande devis facture fournisseur', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Recevoir une livraison ou remettre du matériel', words: 'reception bon livraison materiel numero serie garantie stock', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Payer une facture', words: 'paiement echeance bon a payer acompte retenue garantie penalite', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Suivre une subvention ou l’argent d’un client', words: 'subvention financement financeur client facture versement recette argent recevoir encaisser justificatif prix journee', tab: hasTab('tab:income'), space: 'income' },
  { label: 'Comparer les offres reçues', words: 'offre devis comparer comparaison choisir fournisseur matrice notes criteres prix', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Ajouter une partie prenante', words: 'partie prenante acteur influence interet raci role responsabilite', tab: hasTab('tab:stakeholders'), space: 'stakeholders' },
  { label: 'Envoyer une communication', words: 'communication informer message annonce plan', tab: hasTab('tab:communications') },
  { label: 'Lancer un sondage', words: 'sondage enquete avis vote satisfaction question voir apercu', tab: hasTab('tab:surveys') },
  { label: 'Saisir les temps passés', words: 'temps passe heure jour feuille pointer pointage saisir mes heures minuteur noter ajouter', tab: hasTab('tab:timesheets'), space: 'workload' },
  { label: 'Préparer la recette', words: 'recette test cas anomalie reserve campagne', tab: hasTab('tab:quality'), space: 'quality' },
  { label: 'Ajouter ou générer un document', words: 'document fichier piece generer note cadrage livrable rediger modele word pdf', tab: hasTab('tab:documents'), space: 'documents' },
  { label: 'Remettre ou valider un livrable', words: 'livrable remettre remise valider validation refuser acceptation reserve critere', tab: hasTab('tab:deliverables'), space: 'deliverables' },
  { label: 'Suivre un déploiement par vagues', words: 'deploiement deployer vague site poste service migration inventaire installation etape', tab: hasTab('tab:rollout'), space: 'rollout' },
  { label: 'Suivre une exigence, une preuve ou une assurance', words: 'exigence preuve conformite certificat attestation assurance habilitation validite echeance controle renouveler norme', tab: hasTab('tab:compliance'), space: 'compliance' },
  { label: 'Inscrire des personnes à une formation', words: 'formation former session inscription inscrire place presence emargement personne formee convoquer convocation', tab: hasTab('tab:training'), space: 'training' },
  { label: 'Préparer le programme et inviter des personnes', words: 'programme evenement salle horaire grille invite invitation inviter reponse accueil arrivee convier ceremonie inauguration liste attente table badge', asked: 'liste d’attente|inviter quelqu’un', tab: hasTab('tab:guests'), space: 'guests' },
  { label: 'Noter ou lever une réserve', words: 'reserve lever levee defaut malfacon chantier travaux visite compte rendu photo plan entreprise liste point controle', tab: hasTab('tab:visits'), space: 'visits' },
  { label: 'Noter la journée du chantier', words: 'journal chantier meteo intemperie effectif', tab: hasTab('tab:sitelog'), space: 'sitelog', since: '0.10.11' },
  { label: 'Suivre ce qui reste après la clôture', words: 'suite cloture garantie contrat preavis resultat mesurer apres', tab: hasTab('tab:followups'), space: 'followups' },
  { label: 'Préparer une mise en production', words: 'mise production bascule mep deploiement garantie', tab: (groups) => groups.flatMap((g) => g.tabs).find((t) => searchFold(t.label).includes('mise') && searchFold(t.label).includes('production'))?.key },
  { label: 'Dérouler une opération heure par heure', words: 'deroule heure bascule coupure evenement operation etape minute retour arriere repetition', tab: hasTab('tab:runsheets'), space: 'runsheets' },
  { label: 'Modifier la fiche du projet', words: 'fiche cadrage objectifs perimetre contexte description modifier autre reglage', tab: hasTab('sheet') },
  { label: 'Clôturer le projet', words: 'cloturer cloture fermer terminer fin projet bilan clore archiver', tab: hasTab('sheet') },
  { label: 'Archiver ou supprimer le projet', words: 'archiver supprimer effacer retirer corbeille clore', tab: hasTab('sheet') },
  { label: 'Voir l’historique du projet', words: 'historique journal modifie qui quand trace', asked: 'qui a modifié|qui a changé', tab: hasTab('history') },
  { label: 'Reprendre un ancien texte', words: 'reprendre retrouver texte ce efface perdu description note reunion compte rendu avant version precedent historique annuler', tab: hasTab('history'), since: '0.10.12' },
  { label: 'Restaurer un élément supprimé', words: 'restaurer supprime corbeille efface recuperer', tab: hasTab('tab:trash') },
  { label: 'Imprimer ou exporter le planning', words: 'imprimer impression papier pdf excel ms project gantt frise', tab: viewIn('planning') },
  { label: 'Imprimer ou exporter le tableau de bord', words: 'imprimer impression papier pdf excel projet synthese fait depuis le dernier point', tab: hasTab('cockpit') },
  { label: 'Mettre un graphique dans le tableau de bord', words: 'courbe camembert histogramme diagramme encart statistique chiffre indicateur personnaliser', asked: 'graphique', tab: hasTab('cockpit') },
  { label: 'Fusionner deux éléments en double', words: 'doublon fusion reunir identique meme fiche repete', tab: workIn('list') },
  { label: 'Commenter une fiche, y mentionner quelqu’un (@)', words: 'commentaire mention arobase prevenir collegue avis discuter personne', tab: workIn('list') },
  { label: 'Exporter la liste des tâches', words: 'excel tableur csv action imprimer pdf', tab: workIn('list') },
  { label: 'Dessiner un schéma ou un organigramme', words: 'faire creer dessin procedure carte idees mentale tableau blanc logigramme diagramme organisation fleche angle droit forme etape visio chercher oubliee', tab: hasTab('tab:diagrams') },
  { label: 'Automatiser un geste répété', words: 'automatisme automatique regle declencher essayer tester simuler', tab: hasTab('tab:flows') },
  { label: 'Préparer un formulaire', words: 'formulaire questionnaire demande creer envoyer remplir question condition voir page apercu', tab: hasTab('tab:forms') },
  { label: 'Réserver une salle ou du matériel', words: 'reservation reserver salle materiel vehicule pret emprunter', tab: hasTab('tab:bookings'), space: 'bookings' },
  { label: 'Changer la version de la méthode du projet', words: 'methode version nouvelle passer mettre jour migrer', tab: hasTab('sheet') },
  // D-1288 : fonctions entrées en 0.10.9 et 0.10.10, que la recherche ne connaissait pas.
  { label: 'Vérifier le planning', words: 'controler controle planning tache reliee rien oubliee date tenue avancement anomalie coherence', tab: viewIn('planning') },
  { label: 'Essayer une variante du planning', words: 'variante scenario simulation simuler hypothese essai comparer planning', tab: viewIn('planning') },
  { label: 'Voir la chance de tenir la date de fin', words: 'chance probabilite tenir date fin planning estimation certitude', tab: viewIn('planning') },
  { label: 'Voir les jalons qui glissent', words: 'jalon glisser glisse derive retard bouger tendance planning', tab: viewIn('planning') },
  { label: 'Montrer la charge sous le Gantt', words: 'charge personne surcharge lissage lisser niveler planning', tab: viewIn('planning') },
  { label: 'Voir la valeur acquise', words: 'valeur acquise avancement cout performance indice', tab: hasTab('tab:finance'), space: 'budget' },
  { label: 'Choisir un suivi du budget en HT ou en TTC', words: 'tva taxe ht ttc taux budget', tab: hasTab('tab:finance'), space: 'budget' },
  { label: 'Filtrer une liste selon des conditions', words: 'condition filtre filtrer critere trier tache liste', tab: workIn('list') },
  { label: 'Garder une vue enregistrée de la liste', words: 'vue enregistree enregistrer garder affichage colonne tri filtre retrouver', tab: workIn('list') },
  { label: 'Colorer les lignes selon une condition', words: 'couleur colorer condition ligne carte barre surligner mise forme', tab: workIn('list') },
  { label: 'Faire le total d’une colonne', words: 'total somme moyenne colonne nombre additionner', tab: workIn('list') },
  { label: 'Ranger ou élargir les colonnes d’une liste', words: 'colonne largeur elargir etroite ordre deplacer ranger titre tete souris', tab: workIn('list'), since: '0.10.12' },
  { label: 'Trier ou regrouper une liste sur plusieurs colonnes', words: 'tri trier regrouper regroupement groupe plusieurs niveau puis par responsable statut echeance grouper', tab: workIn('list'), since: '0.10.12' },
  { label: 'Coller un tableau d’Excel dans la liste', words: 'coller copier excel tableau bloc case recopier vers bas', tab: workIn('list') },
  { label: 'Agir sur une tâche d’un clic droit', words: 'clic droit menu contextuel souris terminer statut responsable echeance corbeille ligne barre calendrier', tab: workIn('list'), since: '0.10.12' },
  { label: 'Ranger les lignes de l’arbre à la souris', words: 'arbre decoupage glisser ordre ligne sous element parent wbs ranger', asked: 'sous-tâche', tab: workIn('list'), since: '0.10.12' },
  { label: 'Passer à la fiche suivante, ou garder la fiche à côté de la liste', words: 'fiche suivante precedente cote droite panneau lateral liste ouverte enchainer', asked: 'deux fiches', tab: workIn('list'), since: '0.10.12' },
  { label: 'Suivre une fiche ou copier son lien', words: 'suivre abonner prevenir changement fiche lien copier adresse cloche', tab: workIn('list') },
  { label: 'Mettre des étiquettes sur les tâches', words: 'etiquette tag couleur carte kanban classer', tab: (groups) => workIn('kanban')(groups) ?? groups.find((g) => g.key === 'taches')?.tabs.find((t) => searchFold(t.label).includes('kanban'))?.key },
  { label: 'Préparer un sprint, suivre une version', words: 'sprint iteration version backlog velocite burndown burnup courbe crees termines par mois agile', tab: hasTab('tab:agile') },
  { label: 'Dérouler les tests d’une campagne', words: 'derouler test campagne recette cas executer scenario echec', tab: hasTab('tab:quality'), space: 'quality' },
  { label: 'Noter une visite avec un téléphone', words: 'telephone mobile smartphone photo hors ligne reseau noter chantier', tab: hasTab('tab:visits'), space: 'visits' },
  { label: 'Ranger un courriel ou un fichier', words: 'glisser courriel mail email outlook piece jointe fichier ranger deposer proposer une action', tab: hasTab('tab:documents'), space: 'documents' },
  { label: 'Citer une tâche dans une page', words: 'citer mention mentionner arobase page document lien', tab: hasTab('tab:documents'), space: 'documents' },
  { label: 'Montrer un document dans tous les projets', words: 'document commun partager tous projets', tab: hasTab('tab:documents'), space: 'documents' },
  { label: 'Préparer une page de suivi pour quelqu’un sans Project OS', words: 'page suivi partager externe exterieur client direction html consulter', tab: hasTab('tab:reports') },
  { label: 'Interdire ce projet aux IA en ligne', words: 'interdire ia sensible confidentiel claude chatgpt assistant bloquer', tab: hasTab('sheet') },
  { label: 'Tirer des actions d’un texte ou d’un fichier Word ou PDF (IA)', words: 'ia assistant claude chatgpt proposition extraire coller compte rendu courriel courrier document docx action tache', tab: hasTab('tab:assistants'), before: 'providers' },
  { label: 'Relier ce projet à un autre outil', words: 'connecteur connexion relier synchroniser glpi planner sharepoint agenda outil', tab: hasTab('tab:connectors'), before: 'connectors' },
  // Fonctions de la 0.10.11.
  { label: 'Lire une facture électronique (Factur-X)', words: 'facture electronique factur x zugferd xml pdf lire avoir fournisseur', tab: hasTab('tab:procurement'), space: 'procurement', since: '0.10.11' },
  { label: 'Ajouter un avoir sur une facture', words: 'avoir facture rembourser remboursement fournisseur rendre somme', tab: hasTab('tab:procurement'), space: 'procurement' },
  { label: 'Estimer une charge avec un abaque', words: 'abaque estimer estimation charge taille complexite', tab: workIn('list'), since: '0.10.11' },
  { label: 'Essayer un déplacement dans le planning', words: 'essayer deplacement simuler decaler date limite effet', tab: viewIn('planning'), since: '0.10.11' },
  { label: 'Analyser le planning', words: 'analyser analyse verifier charge chance jalon planning', tab: viewIn('planning'), since: '0.10.11' },
  { label: 'Disposer automatiquement un schéma', words: 'disposer automatiquement ranger aligner schema procedure fleche sur plusieurs rangees', tab: hasTab('tab:diagrams'), since: '0.10.11' },
  { label: 'Importer dans ce projet', words: 'importer import excel csv tableur fichier', tab: hasTab('tab:imports') },
  // Fonctions de la 0.10.12.
  { label: 'Accueillir des invités avec un téléphone', words: 'accueil accueillir telephone mobile invite arrivee cocher porte accompagnant evenement', tab: hasTab('tab:guests'), space: 'guests', since: '0.10.12' },
  { label: 'Réunir plusieurs enregistrements d’une réunion', words: 'reunir enregistrement son transcription texte parle compte rendu plusieurs partie', tab: hasTab('tab:meetings'), space: 'meetings', since: '0.10.12' },
  { label: 'Écrire un compte rendu en PDF', words: 'compte rendu pdf reunion exporter enregistrer envoyer', tab: hasTab('tab:meetings'), space: 'meetings', since: '0.10.12' },
  { label: 'Répondre à un commentaire, ou le marquer comme réglé', words: 'commentaire repondre reponse regler regle rouvrir fil discussion adresse lien', tab: workIn('list'), since: '0.10.12' },
  { label: 'Allonger ou créer une tâche à la souris dans le calendrier', words: 'calendrier barre bord tirer glisser etirer jour vide duree ajouter element', tab: workIn('calendar'), since: '0.10.12' },
  { label: 'Taper les prédécesseurs dans le Gantt', words: 'predecesseur colonne dependance lien ms project fin debut 14fd saisir', tab: viewIn('planning'), since: '0.10.12' },
  // Fonctions de la 0.10.13.
  { label: 'Interrompre une tâche, puis la reprendre', words: 'interrompre interruption pause arret arreter suspendre reprendre reprise tache planning', tab: viewIn('planning'), since: '0.10.13' },
  { label: 'Remplir le journal de chantier hors du bureau', words: 'journal chantier telephone mobile smartphone photo meteo hors ligne', tab: hasTab('tab:sitelog'), space: 'sitelog', since: '0.10.13' },
];

/** Geste d'un projet qui ouvre une fenêtre et non une rubrique : seulement dans le projet affiché, quand la personne peut changer sa méthode. */
const ADD_SPACE = { label: 'Ajouter une rubrique au projet', words: 'rubrique onglet menu manque espace module activer' };

/** Gestes du cadre (D-1288) : dans cet ordre, ceux que `acts` permet. */
const FRAME_GESTURES: readonly { act: FrameAct; label: string; words: string; where: string }[] = [
  { act: 'favorites', label: 'Choisir mes favoris', words: 'favori epingler etoile raccourci rubrique menu marque page projet', where: 'Menu de gauche' },
  { act: 'beside', label: 'Regarder deux projets côte à côte', words: 'comparer deuxieme second fenetre ecran split partage simultane autre projet cote', where: 'Menu du projet' },
  { act: 'back', label: 'Revenir à la page précédente', words: 'retour arriere precedent avant historique navigation derniere page fleche', where: 'En haut du menu' },
  { act: 'lock', label: 'Verrouiller l’Espace de travail', words: 'verrouiller verrou bloquer mot passe absence session proteger', where: 'Menu de gauche' },
  { act: 'leave', label: 'Fermer ou changer d’Espace de travail', words: 'quitter fermer changer sortir deconnecter espace travail autre', where: 'Menu de gauche' },
];

/** Nouveautés de la version, dans l'Aide. */
const NEWS = { label: 'Voir les nouveautés', words: 'nouveaute nouveau neuf quoi version changement journal recent' };

/** Tout ce que fait l'application, dans l'Aide (D-1415). */
const FUNCTIONS = { label: 'Voir toutes les fonctions', words: 'fonction tout faire possible capable liste besoin decouvrir' };

/** Réglages du panneau « Rappels », présent sur tout écran. */
const REMINDER_SETTINGS = { label: 'Régler les rappels', words: 'rappel notification alerte prevenir heure tache frequence reglage bureau' };

/** Gestes nommés de l'application. */
export const APP_GESTURES: readonly AppGesture[] = [
  { label: 'Créer un projet', words: 'creer nouveau projet demarrer', entry: 'shell:projects' },
  { label: 'Dupliquer un projet', words: 'dupliquer copier recopier modele projet', entry: 'shell:projects' },
  { label: 'Voir ce qui est en retard ou bloqué', words: 'retard tache bloque depasse urgent echeance aujourd hui', entry: 'shell:my-work' },
  { label: 'Placer mes tâches du jour heure par heure', words: 'heure horaire plan jour journee creneau agenda grille quatorze midi poser', entry: 'shell:my-work', since: '0.10.12' },
  { label: 'Chercher parmi les tâches de tous les projets', words: 'toute tache action tous projet kanban calendrier planning filtrer retard bloque grouper regrouper', asked: 'plan', entry: 'all-tasks' },
  { label: 'Voir les risques de tous les projets', words: 'risque probleme tous projet', entry: 'all-risks' },
  { label: 'Voir les décisions de tous les projets', words: 'decision registre arbitrage tous projet', entry: 'decisions' },
  { label: 'Suivre les fournisseurs et marchés de tous les projets', words: 'fournisseur marche contrat entreprise prestataire tous projet', entry: 'suppliers' },
  { label: 'Noter une demande avant qu’elle devienne un projet', words: 'demande besoin idee recevoir trier accepter refuser projet', entry: 'requests' },
  { label: 'Ajouter une personne', words: 'personne collegue contact membre annuaire nouvelle fiche competence', entry: 'people' },
  { label: 'Réserver une salle ou du matériel', words: 'reservation salle materiel vehicule pret emprunter', entry: 'bookings' },
  { label: 'Ajouter un champ à une fiche', words: 'champ methode colonne information personnaliser propriete', entry: 'studio' },
  { label: 'Faire ou restaurer une sauvegarde', words: 'sauvegarde sauvegarder copie restaurer backup perdre', entry: 'backup' },
  { label: 'Brancher l’assistant IA', words: 'ia assistant claude chatgpt openai ollama cle brancher intelligence artificielle', entry: 'providers' },
  { label: 'Choisir une IA à installer sur cet ordinateur', words: 'ia quel modele choisir mesurer cette locale ollama memoire poste temps reponse', entry: 'providers', since: '0.10.12' },
  { label: 'Poser une question à l’assistant', words: 'assistant ia question demander claude chatgpt', entry: 'assistant-ia' },
  { label: 'Changer l’apparence (clair, sombre)', words: 'apparence theme sombre clair couleur police taille texte caractere police grand taille ecran mode nuit noir contraste zoom agrandir loupe', entry: 'apparence' },
  { label: 'Serrer les lignes des listes', words: 'ligne serree serre dense compact tableau hauteur petite fenetre liste affichage', entry: 'apparence', since: '0.10.12' },
  { label: 'Changer le menu de gauche', words: 'menu presentation groupe complet liste courte deux colonne barre lateral navigation changer', entry: 'apparence' },
  { label: 'Changer le raccourci qui ajoute une tâche', words: 'raccourci clavier touches ajouter tache ajout rapide couper', entry: 'quick-add' },
  { label: 'Mes jours de travail et absences', words: 'jours travail conges vacances absence ferie temps partiel retard compter regler', entry: 'workdays' },
  { label: 'Créer ou modifier une méthode', words: 'methode statut workflow type champ studio ajouter colonne personnaliser', entry: 'studio' },
  { label: 'Créer ou retrouver un modèle', words: 'modele gabarit creer word excel powerpoint message mail projet tache page schema rapport sondage importer exporter version', entry: 'studio-home' },
  { label: 'Modèles de documents', words: 'modele document gabarit word note exemple fichier', entry: 'documents' },
  { label: 'Donner la même allure à tous les documents (charte)', words: 'charte graphique logo couleur police entete pied page identite', entry: 'charter' },
  { label: 'Importer un fichier (Excel, MS Project)', words: 'importer import excel csv ms project mpp tableur', entry: 'imports' },
  { label: 'Reprendre un tableau Trello ou Planner', words: 'trello planner tableau carte kanban colonne importer import reprendre csv json excel', entry: 'imports', since: '0.10.13' },
  { label: 'Travailler en équipe : créer ou rejoindre', words: 'equipe creer rejoindre inviter code recu membre collegue plusieurs travailler ensemble', asked: 'inviter quelqu’un|inviter une personne', entry: 'team' },
  { label: 'Partager un projet avec l’équipe', words: 'partager ouvrir acces collegue inviter ensemble', entry: 'team' },
  { label: 'Vérifier que deux ordinateurs montrent la même chose', words: 'ecart difference different ordinateur compare comparer relire envoi equipe collegue pas pareil etat du dossier partage version', entry: 'team', since: '0.10.12' },
  { label: 'Partager un projet par fichier', words: 'partager envoyer echanger fichier poste copie', entry: 'sharing' },
  { label: 'Voir toutes les réunions', words: 'reunions toutes agenda calendrier', entry: 'shell:meetings' },
  { label: 'Voir mon travail du jour', words: 'mon travail jour aujourd hui taches retard bloque echeance delai semaine', entry: 'shell:my-work' },
  { label: 'Voir le portefeuille de projets', words: 'portefeuille projets synthese vue ensemble meteo', entry: 'portfolio' },
  { label: 'Voir la charge de travail', words: 'charge surcharge disponibilite capacite personne partagee trop lissage lisser', entry: 'portfolio-workload' },
  { label: 'Voir les étapes de tous les projets', words: 'feuille route roadmap etape jalon frise tous projet glisser', entry: 'portfolio-roadmap' },
  { label: 'Voir ce qui part en production', words: 'mise production mep bascule tous projet calendrier', entry: 'portfolio-releases' },
  { label: 'Interdire une période de mise en production', words: 'interdire periode gel mise production eviter bloquer', entry: 'portfolio-releases' },
  { label: 'Voir le budget de tous les projets par année', words: 'budget annee annuel pluriannuel investissement plan tous projet prevu commande paye reste financer argent subvention', entry: 'portfolio-budget', since: '0.10.13' },
  { label: 'Voir les dépendances entre projets', words: 'dependance lien projet attente conflit', entry: 'portfolio-dependencies' },
  { label: 'Noter et classer les projets', words: 'priorite prioriser critere note score classer projet', entry: 'portfolio-priorities' },
  { label: 'Suivre un programme ou un objectif', words: 'programme objectif gain direction strategie okr', entry: 'portfolio-programs' },
  { label: 'Choisir les projets à lancer selon le budget', words: 'choix budget argent selection retenir lancer portefeuille essai', entry: 'portfolio-selection' },
  { label: 'Enregistrer un arbitrage entre projets', words: 'arbitrage arbitrer comite decision portefeuille', entry: 'portfolio-arbitrations' },
  { label: 'Compter un champ ou le temps passé dans un rapport', words: 'rapport encart somme moyenne total champ temps passe service lot ranger graphique statistique chiffre indicateur nombre', asked: 'graphique', entry: 'reports', since: '0.10.12' },
  { label: 'Déposer un rapport tout seul dans un dossier', words: 'rapport deposer depot automatique programmer chaque lundi semaine mois pdf excel dossier partage envoyer regulier', entry: 'reports', since: '0.10.13' },
  { label: 'Voir qui fait quoi (rapport)', words: 'qui fait quoi responsable repartition personne rapport', entry: 'reports' },
  { label: 'Protéger l’Espace de travail par un mot de passe', words: 'chiffrer chiffrement securite verrouiller verrou oublier poste souvenir demander ouverture', entry: 'vault' },
  { label: 'Changer le mot de passe de l’Espace de travail', words: 'changer mot passe modifier chiffrement cle secours', entry: 'vault' },
  { label: 'Retrouver ou refaire la clé de secours', words: 'cle secours feuille recuperation oublie perdu mot passe imprimer', entry: 'vault' },
  { label: 'Gérer les mots de passe (coffre)', words: 'coffre mot passe secret identifiant', entry: 'vault' },
  { label: 'S’identifier auprès du proxy du réseau', words: 'proxy reseau identification identifiant mot passe internet bloque', entry: 'vault' },
  { label: 'Mettre à jour l’application', words: 'mise jour version update installer', asked: 'version', entry: 'updates' },
  { label: 'Brancher un connecteur (GLPI, Microsoft 365…)', words: 'connecteur connexion marche panne tester glpi microsoft 365 teams outlook sharepoint planner agenda', entry: 'connectors' },
  { label: 'Dicter une tâche', words: 'dicter dictee voix micro parler vocal', asked: 'micro|microphone', entry: 'shell:my-work' },
  { label: 'Emporter ma journée sur un téléphone', words: 'emporter telephone mobile smartphone page hors ligne deplacement', entry: 'shell:my-work' },
  { label: 'Faire le point sur la semaine', words: 'point semaine bilan replacer revue hebdomadaire', entry: 'shell:my-work' },
  { label: 'Faire revenir une tâche (tous les lundis…)', words: 'recurrent recurrence repeter repetition lundi mardi mercredi jeudi vendredi semaine mois hebdomadaire mensuel recurrente tache periodique repetitive', asked: 'tâche récurrente|tâche répétitive|récurrente', entry: 'shell:my-work' },
  { label: 'Ouvrir un projet d’exemple', words: 'exemple demonstration demo essayer decouvrir', entry: 'shell:projects' },
  { label: 'Écrire une formule', words: 'formule calcul calculer tableur champ arrondi', entry: 'studio' },
  { label: 'Revenir à la version d’avant d’une méthode', words: 'methode version avant precedente annuler revenir', entry: 'studio' },
  { label: 'Choisir des mots toujours masqués pour l’IA', words: 'masquer masque mot anonymiser anonyme confidentiel cacher', entry: 'providers' },
  { label: 'Laisser Claude ou ChatGPT lire vos projets', words: 'claude chatgpt lire lecture proposer proposition changement mcp', entry: 'lecture-ia' },
  { label: 'Voir tous mes éléments ouverts', words: 'tous mes elements ouverts nom tache incident anomalie exigence', entry: 'shell:my-work' },
  { label: 'Exporter les données', words: 'exporter donnees extraction tout sortir json archive', entry: 'backup' },
  { label: 'Choisir combien de temps garder les projets', words: 'duree conservation garder effacer rgpd cloture', entry: 'conservation' },
  { label: 'Choisir combien de temps garder les données d’un projet qui dure', words: 'duree conservation invite reponse courriel envoi question ancien effacer rgpd', entry: 'conservation', since: '0.10.12' },
  { label: 'Remplir la fiche du registre des traitements', words: 'registre traitement rgpd fiche word delegue protection donnees cnil', entry: 'conservation', since: '0.10.12' },
  { label: 'Garder ou retirer le lieu des photos', words: 'photo lieu gps position prise vue image geolocalisation', entry: 'conservation' },
  { label: 'Voir qui a changé quoi', words: 'journal trace historique audit modification qui quand modifie', asked: 'qui a modifié|qui a changé', entry: 'journal' },
  { label: 'Tout ce qui concerne une personne', words: 'tout ce qui la concerne personne rgpd donnees droit acces', entry: 'people' },
  { label: 'Voir l’état des connexions', words: 'etat connexion enregistrer panne surveiller reconnecter agenda', entry: 'connectors' },
  { label: 'Prévenir automatiquement un autre outil', words: 'prevenir automatiquement canal teams slack mattermost webhook avis message', entry: 'connectors', since: '0.10.11' },
  { label: 'Être prévenu d’un nouveau courriel', words: 'me prevenir d un nouveau message messagerie mail courriel recu rappel surveiller', entry: 'connectors', since: '0.10.12' },
  { label: 'Transcrire un enregistrement ou une vidéo', words: 'transcription transcrire voix son video enregistrement reunion audio micro enregistrer', asked: 'enregistrer une réunion|enregistrer la réunion|enregistrer réunion', entry: 'recordings' },
];

/** Mots trop courants pour dire à eux seuls ce que la personne cherche (D-812) : ils ne suffisent pas à un geste « au plus proche ». */
const COMMON = new Set(
  ['ajouter', 'creer', 'nouveau', 'nouvelle', 'modifier', 'changer', 'voir', 'ouvrir', 'mettre', 'regler', 'gerer', 'trouver', 'retrouver', 'chercher', 'noter', 'suivre', 'preparer', 'projet', 'application', 'tout', 'toute', 'tous', 'nom', 'liste', 'jour', 'plan'].map(singular),
);

/** 2,5 : le nom commence par ces deux mots ou plus (D-1506) ; 2 : tous les mots dans le nom ; 1 : tous trouvés (nom, espace ou mots voisins) ; 0 : non retenu. */
function score(words: readonly string[], label: string, extra: string): number {
  if (words.length === 0) return 0;
  const inLabel = wordsOf(label).map(singular);
  const all = [...inLabel, ...wordsOf(extra).map(singular)];
  const hit = (pool: readonly string[]) => words.every((w) => pool.some((p) => p.startsWith(w)));
  if (hit(inLabel)) return words.length > 1 && words.every((w, i) => inLabel[i]?.startsWith(w)) ? 2.5 : 2;
  return hit(all) ? 1 : 0;
}

/** Mots d'une phrase, tous gardés, au singulier. */
const spoken = (text: string) => wordsOf(text).map(singular).join(' ');

/** Saisie qui dit une des phrases du geste (`Asked`) ; un mot seul doit être toute la saisie. */
export function isAsked(query: string, asked: string | undefined): boolean {
  const raw = asked ? spoken(query) : '';
  return raw !== '' && asked!.split('|').map(spoken).some((phrase) => (phrase.includes(' ') ? ` ${raw} `.includes(` ${phrase} `) : raw === phrase));
}

/** Part reconnue d'une saisie dont un mot au moins ne l'est pas : 2 par mot du nom, 1 par mot voisin ; 0 quand seuls des mots courants le sont. */
function partial(words: readonly string[], label: string, extra: string): number {
  const inLabel = wordsOf(label).map(singular);
  const around = wordsOf(extra).map(singular);
  const known = words.map((w) => (w.length < 3 ? 0 : inLabel.some((p) => p.startsWith(w)) ? 2 : around.some((p) => p.startsWith(w)) ? 1 : 0));
  return known.some((n, i) => n > 0 && !COMMON.has(words[i]!)) ? known.reduce<number>((sum, n) => sum + n, 0) : 0;
}

/** Pour les gestes de la page ouverte (D-1416) : la même règle. */
export const matchScore = score;

type Score = (words: readonly string[], label: string, extra: string) => number;
/** Règle d'un geste nommé : ses phrases d'abord, puis ses mots. */
type Rate = (words: readonly string[], g: Asked & { label: string; words: string }) => number;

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
  const spaces = new Map(
    nav.groups.flatMap((g) => g.tabs.flatMap((t) => [...(t.views ?? []).map((v) => [v.key, { space: g.label, tab: v.label ? `${t.label} › ${v.label}` : t.label }] as const), [t.key, { space: g.label, tab: t.label }] as const])),
  );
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

/** Type ajouté en une ligne dans la rubrique `tab` ; aucun hors des vues du travail courant. */
export const workTypeOf = (nav: Pick<CurrentProjectNav, 'groups'>, tab: string): string | undefined => nav.groups.flatMap((g) => g.tabs).find((t) => t.key === tab)?.work?.typeKey;

/** Gestes nommés d'un ou de plusieurs projets ; un même geste est proposé dans chaque projet avant le geste suivant. */
function addProjectGestures(places: readonly ProjectPlace[], add: (g: Gesture, s: number) => void, words: readonly string[], rate: Rate): void {
  for (const g of PROJECT_GESTURES)
    for (const p of places) {
      const tab = tabOf(g, p.nav);
      if (!tab || !p.has(tab)) continue;
      const typeKey = g.adds && p.nav.add ? workTypeOf(p.nav, tab) : undefined;
      add(
        { id: `projet:${p.nav.projectId}:${g.label}`, label: g.label, where: p.whereOf(tab), route: p.routeOf(tab), ...(typeKey ? { action: { kind: 'add-item' as const, projectId: p.nav.projectId, typeKey } } : {}) },
        rate(words, g),
      );
    }
}

/** Rubriques que le projet affiché n'a pas et que la saisie demande : « Ajouter la rubrique « Budget » » (D-812). */
function addMissingSpaces(place: ProjectPlace, add: (g: Gesture, s: number) => void, words: readonly string[], rate: Rate): void {
  const { nav } = place;
  if (!nav.addSpace) return;
  const where = `Projet « ${nav.projectName} » › Ajouter une rubrique…`;
  const route: Route = { kind: 'project', projectId: nav.projectId };
  add({ id: 'projet:rubrique', label: ADD_SPACE.label, where, route, action: { kind: 'add-space' } }, rate(words, ADD_SPACE));
  const best = new Map<keyof typeof SPACE_NAMES, number>();
  for (const g of PROJECT_GESTURES) {
    if (!g.space || tabOf(g, nav)) continue;
    best.set(g.space, Math.max(best.get(g.space) ?? 0, rate(words, g)));
  }
  for (const [space, s] of best) add({ id: `projet:rubrique:${space}`, label: `Ajouter la rubrique « ${SPACE_NAMES[space]} »`, where, route, action: { kind: 'add-space', space } }, s);
}

/** Gestes qui répondent à la saisie, les plus proches d'abord, `max` au plus ; aucun ne répond à tous les mots : les plus proches, marqués `close`. */
export function findGestures(query: string, sources: GestureSources, max = 6): Gesture[] {
  const words = queryWords(query);
  if (words.length === 0 || words.every((w) => w.length < 2)) return [];
  const exact = gather(words, sources, score, query).slice(0, max);
  if (exact.length > 0 || words.length < 2) return exact;
  return gather(words, sources, partial).slice(0, Math.min(max, CLOSE_MAX)).map((g) => ({ ...g, close: true as const }));
}

function gather(words: readonly string[], sources: GestureSources, score: Score, query = ''): Gesture[] {
  const rate: Rate = (w, g) => (isAsked(query, g.asked) ? 3 : score(w, g.label, g.words));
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
    addProjectGestures([place], add, words, rate);
    addMissingSpaces(place, add, words, rate);
    for (const group of project.groups)
      for (const t of group.tabs) add({ id: `rubrique:${t.key}`, label: `Ouvrir « ${t.label} »`, where: place.whereOf(t.key), route: place.routeOf(t.key) }, score(words, t.label, t.aliases ? `${group.label} ${t.aliases}` : group.label));
  }

  const entries = new Map(sources.entries.map((e) => [e.key, e.label]));
  const partOf = (key: string) => spaceDef(spaceOfEntry(key)).label;
  const appWhere = (key: string) => `${partOf(key)} › ${entries.get(key)}`;
  for (const g of APP_GESTURES) {
    if (!entries.has(g.entry)) continue;
    add({ id: `appli:${g.label}`, label: g.label, where: appWhere(g.entry), route: sources.routeOf(g.entry) }, rate(words, g));
  }
  const near = project ? [project] : (sources.recents ?? []);
  for (const g of PROJECT_GESTURES) {
    if (!g.before || !entries.has(g.before) || near.some((nav) => tabOf(g, nav))) continue;
    add({ id: `appli:${g.label}`, label: g.label, where: appWhere(g.before), route: sources.routeOf(g.before) }, rate(words, g));
  }
  if (entries.has(HELP_ENTRY)) add({ id: 'appli:nouveautes', label: NEWS.label, where: `${entries.get(HELP_ENTRY)} › Nouveautés`, route: sources.routeOf(HELP_ENTRY), action: { kind: 'news' } }, score(words, NEWS.label, NEWS.words));
  if (entries.has(HELP_ENTRY)) add({ id: 'appli:fonctions', label: FUNCTIONS.label, where: `${entries.get(HELP_ENTRY)} › Toutes les fonctions`, route: sources.routeOf(HELP_ENTRY), action: { kind: 'functions' } }, score(words, FUNCTIONS.label, FUNCTIONS.words));
  for (const g of FRAME_GESTURES) {
    if (sources.acts?.includes(g.act)) add({ id: `cadre:${g.act}`, label: g.label, where: g.where, route: sources.routeOf('shell:my-work'), action: { kind: 'frame', act: g.act } }, rate(words, g));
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
  if (!project) addProjectGestures((sources.recents ?? []).map(placesOf), add, words, rate);
  // NOV-02 : fiches « Comment faire… » de l'Aide, après les gestes qui mènent directement à l'écran (score plafonné à 1).
  if (entries.has(HELP_ENTRY)) {
    for (const t of HOW_TO) {
      add(
        { id: `aide:${t.id}`, label: `Aide : ${t.title}`, where: `${entries.get(HELP_ENTRY)} › Comment faire…`, route: sources.routeOf(HELP_ENTRY), helpTopic: t.id },
        isAsked(query, t.asked) ? 3 : Math.min(1, score(words, t.title, t.words)),
      );
    }
  }

  return found
    .sort((a, b) => b.score - a.score || a.rank - b.rank)
    .map(({ id, label, where, route, helpTopic, action }) => ({ id, label, where, route, ...(helpTopic ? { helpTopic } : {}), ...(action ? { action } : {}) }));
}
