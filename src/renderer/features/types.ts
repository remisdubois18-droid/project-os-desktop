/**
 * CONTRAT PARTAGÉ (interface) — points d'extension de l'interface par module.
 * Un module apporte des sections d'espace (menu latéral) et des onglets de projet.
 * Chaque module ne modifie que son dossier `features/<module>/` ; l'agrégation est dans registry.ts.
 */
import type { FunctionComponent, ReactNode } from 'react';
import type { AnalysisRecord } from '../../core/contracts/api/analyses';
import type { ProcurementEquipmentRow } from '../../core/contracts/api/procurement';
import type { MeetingHours } from '../../core/contracts/api/meetings';
import type { WorkcalState } from '../../core/contracts/api/workcal';
import type { Item, MethodVersionRecord, Project, ProjectBoard } from '../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef, StateCategory, ViewDef } from '../../core/contracts/method';
import type { ReadyColor } from '../../core/domain/color-rules';
import type { LabelColorKey } from '../../core/domain/labels';
import type { ViewTableOptions } from '../../core/domain/view-table';
import type { ListDisplay } from '../../core/ui/layout';
import type { WorkTemplateContent, WorkTemplateOf } from '../../core/work-templates/model';
import type { TemplateHead } from '../components/templates/template-gestures';
import type { ProposalNature } from '../../core/meetings/proposable';

/** Salle choisie pour une réunion qui n'existe pas encore (D-1070). */
export interface PickedRoom {
  id: string;
  name: string;
  place: string;
}

export interface MeetingRoomGesture {
  /** La méthode du projet montre-t-elle les salles ? */
  offered(def: MethodDefinition): boolean;
  /** Liste des salles, avec ce qui est libre à toutes ces dates ; `hours` nul : journée entière. */
  Choice: FunctionComponent<{ id: string; dates: readonly string[]; hours: Pick<MeetingHours, 'start' | 'end'> | null; value: PickedRoom | null; onChange: (room: PickedRoom | null) => void; disabled?: boolean }>;
  /** Réserve pour ces réunions, toutes datées. Rend celles qui ont la salle, et ce qui n'a pas pu l'être, dit en clair. Ne lève pas. */
  book(p: { projectId: string; room: PickedRoom; meetings: readonly { id: string; date: string }[]; hours: Pick<MeetingHours, 'start' | 'end'> | null }): Promise<{ booked: string[]; problem: string | null }>;
}

export interface WorkspaceSection {
  key: string;
  label: string;
  /** Ordre dans le menu latéral (Projets = 0). */
  order: number;
  render: () => ReactNode;
}

export interface ProjectContext {
  project: Project;
  /** La définition comprend les tableaux ajoutés au projet (D-606), après les vues de la méthode. */
  method: MethodVersionRecord;
  /** Tableaux ajoutés au projet, retirés compris. */
  boards?: readonly ProjectBoard[];
  /** Objets non supprimés du projet (rechargés automatiquement après chaque écriture). */
  items: Item[];
  /** Fiches du projet qui ne se lisent pas (D-532) ; absent : aucune. */
  unreadable?: number;
  /**
   * Modules qui ont des données pour ce projet (écart EC-21) : `isAvailable` peut afficher l'onglet d'un module
   * même si la méthode ne le configure plus.
   */
  moduleData: Readonly<Record<string, boolean>>;
  /** Ouvre la fiche d'un objet existant. */
  openItem(id: string): void;
  /** Ouvre le formulaire de création d'un objet du type donné, avec valeurs initiales facultatives. */
  createItem(typeKey: string, preset?: { title?: string; phase?: string; fields?: Record<string, unknown> }): void;
  /**
   * Affiche l'onglet de module de clé donnée (`ProjectTab.key`), s'il est disponible pour le projet. `opening` (tranche l3-1b,
   * facultatif) : paramètre d'ouverture remis à cet onglet seul (`opening` ci-dessous), tant qu'il reste affiché.
   */
  showTab(tabKey: string, opening?: TabOpening): void;
  /**
   * Tranche l3-1b (L3.8-a) : paramètre d'ouverture de l'onglet affiché, s'il a été ouvert par `showTab(clé, opening)` ; absent
   * pour un onglet ouvert directement (barre d'onglets, lien) et pour tout autre onglet. Oublié dès qu'un autre onglet est choisi.
   */
  opening?: TabOpening;
  /** Affiche une vue de la méthode du projet (clé de la vue) : encarts de liste du tableau de bord (EC-13). */
  showView(viewKey: string): void;
  /**
   * D-274 (demande 5 de BAO-14) : ouvre la fenêtre de génération d'un document avec un modèle choisi d'avance et des listes restreintes
   * (procès-verbal d'une campagne de recette). Absent tant que la page projet ne le rend pas : l'appelant cache alors son bouton.
   * Aucun droit n'est décidé ici : la fenêtre et le serveur gardent leurs contrôles (`documents.generate`).
   */
  generateDocument?(p: GenerateDocumentRequest): void;
  /**
   * D-386 (FUN-N18) : prépare dans « Modèles de documents » la copie d'un modèle fourni (clé de bibliothèque) pour un type Document de la
   * méthode, par le geste de « Créer un livrable… ». Présent avec `generateDocument` quand le fournisseur sait le faire. Droits gardés.
   */
  prepareDocumentTemplate?(def: MethodDefinition, libraryKey: string, docTypeKey: string): Promise<PreparedTemplate>;
  /** D-797 : éditeur d'une analyse du projet, montré dans l'écran d'un autre module (comparaison des offres). Absent sans fournisseur. */
  renderAnalysis?: AnalysisRenderer;
}

/** D-797 : rendu d'une analyse par son module ; `canWrite` vient de l'appelant, le serveur garde ses contrôles. */
export type AnalysisRenderer = (ctx: ProjectContext, record: AnalysisRecord, canWrite: boolean) => ReactNode;

/**
 * Tranche l3-1b (L3.8-a ; Demande BAO-7-D6) : paramètre d'ouverture d'un onglet de projet. `reportId` : point d'avancement dont
 * l'onglet « Communications » prépare le rapport (texte « Rapport d'avancement ou de comité », valeurs de ce point seul).
 */
export interface TabOpening {
  reportId?: string;
  /** D-332 : repère de la ligne à montrer à l'arrivée (décision de jalon ouverte depuis le registre des décisions, `useAnchorFocus`). */
  anchor?: string;
  /** D-363 : vue liste de la méthode reprise par l'écran du module (« Registre des réunions »…), à montrer à l'arrivée. */
  view?: string;
}

/** D-274 (demande 5 de BAO-14) : demande d'ouverture de la fenêtre de génération (modèle choisi d'avance, listes restreintes). */
export interface GenerateDocumentRequest {
  templateId?: string | null;
  restrictLists: import('../../core/contracts/api/documents').ListRestriction[];
  restrictNotes: string[];
}

/**
 * D-274 (demande 5 de BAO-14) : fenêtre de génération fournie par un module (celui des documents) et rendue par la page projet quand un
 * onglet appelle `ProjectContext.generateDocument`. Un seul fournisseur ; sans lui, `generateDocument` est absent. Aucun droit décidé ici.
 */
export interface DocumentGenerator {
  render(ctx: ProjectContext, request: GenerateDocumentRequest, close: () => void): ReactNode;
  /** D-386 (FUN-N18) : copie préparée d'un modèle fourni (voir `ProjectContext.prepareDocumentTemplate`). */
  prepareTemplate?(def: MethodDefinition, libraryKey: string, docTypeKey: string): Promise<PreparedTemplate>;
}

/** Résultat de la préparation d'un modèle fourni : la copie prête, ou la phrase du refus. */
export type PreparedTemplate = { ok: true; templateId?: string } | { ok: false; message: string };

/**
 * Groupes d'onglets de la page projet : pilotage (tableau de bord, jalons, risques, budget…), vues de la méthode,
 * suivi (réunions, documents…) et projet (fiche, historique). Un module choisit son groupe ; défaut : `suivi`.
 */
export type ProjectTabGroup = 'pilotage' | 'vues' | 'suivi' | 'projet';

export interface ProjectTab {
  key: string;
  label: string;
  order: number;
  /** Groupe d'affichage de l'onglet (défaut : `suivi`). */
  group?: ProjectTabGroup;
  /** Onglet affiché seulement si la méthode du projet le permet (ex. un type de trait `meeting`). */
  isAvailable(ctx: ProjectContext): boolean;
  render(ctx: ProjectContext): ReactNode;
  /** Types d'élément que crée le bouton principal quand la rubrique est affichée (UX-N07), dans l'ordre de préférence ; les suivants viennent en tête d'« Autre élément… » (D-1289). */
  createTypes?(ctx: ProjectContext): readonly string[];
}

/** Encart ajouté par un module au tableau de bord du projet (UC-15), après les encarts du noyau. */
export interface CockpitCard {
  key: string;
  order: number;
  /** Encart affiché seulement si la méthode du projet le permet. */
  isAvailable(ctx: ProjectContext): boolean;
  render(ctx: ProjectContext): ReactNode;
}

/** Onglet du brouillon de méthode du Studio où un module peut proposer d'insérer des éléments ; `flows` : automatismes proposés, sous les statuts (D-634). */
export type StudioInsertTarget = 'types' | 'workflows' | 'flows';

/**
 * Contexte d'un emplacement du Studio (écart EC-39, D3-8 du moment A des missions 3) : le module reçoit le brouillon et
 * rend un **brouillon complet modifié**, construit avec les aides du Studio (`src/core/studio/**`, lecture seule) et
 * validé par `validateMethodDefinition` avant l'appel à `apply`. Le Studio l'applique comme une modification ordinaire
 * (rien n'est enregistré avant « Enregistrer » ; la validation continue du Studio s'applique).
 */
export interface StudioDraftContext {
  draft: MethodDefinition;
  apply(next: MethodDefinition): void;
}

/** Emplacement ajouté par un module dans un onglet du brouillon de méthode (ex. « Insérer depuis un pack »). */
export interface StudioInsert {
  key: string;
  target: StudioInsertTarget;
  order: number;
  render(ctx: StudioDraftContext): ReactNode;
}

/**
 * Contexte d'une action de vue (P3-4 : export des vues, chantier L) : la vue, le projet et les options d'affichage
 * courantes. La table exportée se calcule par la règle unique `viewTable` (`src/core/domain/view-table.ts`).
 */
export interface ViewActionContext {
  project: ProjectContext;
  view: ViewDef;
  options: ViewTableOptions;
  /**
   * Lit, au clic sur « Exporter… », ce que la vue affiche (TL3B pour la Liste, TL3C pour les quatre vues) pour offrir le choix.
   * `undefined` : la vue n'a rien publié (Kanban en mode mixte, tableau pas prêt) ; aucun choix n'est alors offert.
   */
  readScope?: () => ViewExportScope | undefined;
}

/**
 * Lignes d'une vue (TL3B pour la Liste, TL3C pour les quatre vues) : `total` = toutes ses lignes avec sa recherche et son masquage, SANS le filtre commun ;
 * `shownIds` = les identifiants des lignes affichées, dans l'ordre de l'écran ; `filterActive` = un filtre commun est actif ;
 * `archived` = cartes archivées de la vue, retirées de l'écran sans être un filtre (T4a).
 */
export interface ViewExportScope {
  total: number;
  shownIds: readonly string[];
  filterActive: boolean;
  /** Seule la condition de la vue, réglée par la méthode, cache des lignes (D-597) : les phrases parlent d'elle, pas d'un filtre. */
  byView?: boolean;
  archived: number;
  /** Planning seulement (DSA-22) : la frise elle-même, imprimable en PDF ; `wait` = pourquoi elle ne l'est pas encore. */
  drawing?: { label: string; hint: string; wait: string | null; open: () => void };
  /** Couleurs de la vue (D-1168) : règles qui jouent, et couleur de chaque élément. */
  colors?: { legend: readonly ReadyColor[]; byId: ReadonlyMap<string, LabelColorKey> };
  /** Liste seulement : le calcul choisi sous chaque colonne. */
  totals?: ListDisplay['totals'];
  /** Calendrier seulement : éléments affichés (retenus par le filtre) qui n'ont pas de date, absents de la grille mais présents dans le fichier. */
  undated?: number;
}

/** Action ajoutée par un module à la barre d'une vue de la méthode (ex. « Exporter »). */
export interface ViewAction {
  key: string;
  order: number;
  render(ctx: ViewActionContext): ReactNode;
}

/** Mandat D-288, atelier (S16), ajout : source d'une proposition faite depuis un panneau de réunion (synthèse d'un sondage). */
export interface MeetingProposalSource {
  /** Point d'origine montré dans le titre de la fenêtre. */
  label: string;
  /** Extrait prérempli, conservé avec la proposition (`meetings.createProposal`, `excerpt`). */
  excerpt: string;
  /** Libellé du champ de l'extrait. */
  excerptLabel: string;
  /** Natures proposées (action, décision, exigence : `core/meetings/proposable.ts`). */
  natures: readonly ProposalNature[];
}

/**
 * Contexte d'un panneau de module dans l'écran d'une réunion (pré-câblage P3-3, D3-6 b ; enregistrement, chantier M) :
 * la réunion affichée, la catégorie de son état et si son contenu est modifiable (réunion non annulée).
 */
export interface MeetingPanelContext {
  project: ProjectContext;
  meetingId: string;
  category: StateCategory | null;
  editable: boolean;
  /**
   * Mandat D-288, atelier (S16), ajout facultatif : ouvre la fenêtre « Proposer » des réunions (`ProposalDialog`) avec cette source.
   * Absent quand la réunion n'est pas modifiable : le module cache alors son geste.
   */
  propose?(source: MeetingProposalSource): void;
}

/** Panneau ajouté par un module sous l'en-tête d'une réunion (ex. enregistrement du micro, propositions d'IA). */
/**
 * Chantier IA-ANON (étape 3) — contexte d'un encart de module dans la fiche d'un élément existant, près de l'historique
 * (marques posées sur un champ, par exemple « rempli par l'assistant »). Ajout seul, facultatif.
 */
export interface ItemFieldMarksContext {
  projectId: string;
  item: Item;
  type: ObjectTypeDef;
  def: MethodDefinition;
  /** Chantier IA-ANON (relance 1) : vrai si la fiche a des modifications non enregistrées (le module peut alors bloquer une écriture). */
  dirty?: boolean;
  /** ERG-12 (audit du 21/12/2026) : ce que la fiche sait déjà du projet ; absent quand la fiche ne peut pas ouvrir une autre fiche. */
  sheet?: { method: MethodVersionRecord; items: Item[]; writable: boolean; teamRights?: Project['teamRights']; openItem: (id: string) => void };
}

/** Chantier IA-ANON (étape 3) — encart d'un module dans la fiche d'un élément (rien n'est rendu si le module n'a rien à dire). */
export interface ItemFieldMarks {
  key: string;
  order: number;
  /** ERG-12 : `status`, juste après le statut ; absent, près de l'historique. */
  placement?: 'status';
  /** D-1293 : encart fait d'abord d'un bouton ; ceux qui se suivent tiennent sur une ligne. */
  row?: true;
  render(ctx: ItemFieldMarksContext): ReactNode;
  /** Chantier IA-ANON (relance 1) : marque rendue **à côté d'un champ** de la fiche (facultatif ; rien si le module n'a rien à dire). */
  renderField?(ctx: ItemFieldMarksContext & { fieldKey: string }): ReactNode;
}

/** D-1205 : un écran qui montre un élément hors de sa fiche dit qu'il est ouvert, et qui d'autre y est. */
export interface OpenedByContext {
  projectId: string;
  itemId: string;
  /** La personne écrit en ce moment. */
  dirty: boolean;
  /** Le mot de l'écran : « Bo écrit aussi dans cette réunion ». */
  what: 'réunion';
}

export interface MeetingPanel {
  key: string;
  order: number;
  /** À côté de l'horaire et du lieu, toujours visible ; sinon, dans le bloc replié de l'enregistrement. */
  withPlace?: true;
  /** En tête de la réunion, au-dessus des onglets : ce qui attend une décision (D-1258). */
  top?: true;
  render(ctx: MeetingPanelContext): ReactNode;
}

/** Emplacement d'un panneau de module (pré-câblage P3-7) : écran d'un projet ou accueil de l'espace. */
export type ModulePanelPlacement = 'project' | 'workspace';

/**
 * Contexte **minimal** d'un panneau de module (pré-câblage P3-7 ; panneaux `ui.panel` des extensions, chantier N ;
 * revue de l'ADR-N8) : ni objets, ni méthode, ni création, ni compte. Le module lit ce qu'il affiche par l'API, sous le
 * contrôle d'accès du compte actif ; l'hôte remonte le panneau à chaque changement de compte.
 */
export interface ModulePanelContext {
  placement: ModulePanelPlacement;
  /** Projet affiché (`project`), sinon `null` (accueil de l'espace). */
  projectId: string | null;
  /**
   * Navigation ordinaire vers la fiche d'un objet d'un projet : l'écran du projet applique le contrôle d'accès et
   * refuse un objet qui n'appartient pas au projet.
   */
  openItem(projectId: string, itemId: string): void;
}

/**
 * Panneau ajouté par un module dans l'écran d'un projet (onglet « Tableau de bord », après le tableau de bord, quelle
 * que soit sa composition) ou à l'accueil de l'espace (liste des projets). Chaque panneau est isolé par une barrière
 * d'erreur : un panneau en échec n'empêche pas l'écran de s'afficher.
 */
export interface ModulePanel {
  key: string;
  order: number;
  placements: readonly ModulePanelPlacement[];
  render(ctx: ModulePanelContext): ReactNode;
}

/**
 * Bandeau d'un module **en tête de tout écran de l'espace** (demande D-3 de la fiche SAV ; REV-DE-1 : bandeau « sauvegarde
 * ancienne ») : posé par le cadre de l'espace au-dessus de l'écran courant, quel qu'il soit (« Mon travail », projets, rubriques).
 * Aucun contexte : le module lit ce qu'il affiche par l'API, sous le contrôle d'accès du compte actif, et ne rend rien quand il
 * n'a rien à dire. Accessibilité : `role="status"` (avertissement) ou `role="alert"` (urgence) porté par le bandeau lui-même,
 * jamais de prise du focus. Chaque bandeau est isolé par une barrière d'erreur et remonté à chaque changement de compte.
 */
export interface ModuleBanner {
  key: string;
  order: number;
  render(): ReactNode;
}

/** D-736 : ce que reçoit l'éditeur d'un modèle de page, de rapport, de sondage ou de tâche. */
export interface WorkTemplateEditorProps<C = WorkTemplateContent> {
  template: TemplateHead;
  content: C;
  /** Retour à la page « Modèles ». */
  onClose: () => void;
  /** Une copie vient d'être faite : elle s'ouvre. */
  onCopied: (id: string) => void;
  /** Une version précédente est revenue : le modèle se relit. */
  onRestored: () => void;
}

export interface ProjectDaysProps {
  project: Project;
  state: WorkcalState;
  canEdit: boolean;
  open: boolean;
  onClose(): void;
}

export interface FeatureModule {
  id: string;
  sections?: WorkspaceSection[];
  projectTabs?: ProjectTab[];
  cockpitCards?: CockpitCard[];
  /** Emplacements dans le brouillon de méthode du Studio (packs d'éléments, EC-39). */
  studioInserts?: StudioInsert[];
  /** Chantier IA-ANON : encarts dans la fiche d'un élément, près de l'historique (marques d'un champ). */
  itemFieldMarks?: ItemFieldMarks[];
  /** Qui d'autre a ouvert cet élément (D-1205), sous le titre de l'écran qui le montre. */
  openedBy?: (ctx: OpenedByContext) => ReactNode;
  /** Partage d'un projet, dans l'en-tête de sa page (D-1363). */
  projectSharing?: (project: Project) => ReactNode;
  /** Actions dans la barre des vues de la méthode (export des vues, FMT-2). */
  viewActions?: ViewAction[];
  /** Panneaux dans l'écran d'une réunion (enregistrement, R-31). */
  meetingPanels?: MeetingPanel[];
  /** Panneaux dans l'écran d'un projet ou à l'accueil de l'espace (`ui.panel` des extensions, P3-7). */
  modulePanels?: ModulePanel[];
  /** Bandeaux en tête de tout écran de l'espace (D-3, fiche SAV). */
  moduleBanners?: ModuleBanner[];
  /** Actions sur l'accueil sans espace ouvert (« Rejoindre une équipe », chantier P ; pré-câblage P-2, NOUVEAU-V7-04). */
  welcomeActions?: WelcomeAction[];
  /** D-274 : fenêtre de génération d'un document ouverte par `ProjectContext.generateDocument` (un seul module la fournit). */
  documentGenerator?: DocumentGenerator;
  /** D-797 : éditeur d'analyse offert aux autres modules par `ProjectContext.renderAnalysis`. Un seul fournisseur. */
  renderAnalysis?: AnalysisRenderer;
  /** D-782 : geste offert sur chaque matériel des achats (« Mettre en réservation »). Un seul fournisseur ; c'est un hook, appelé une fois par écran. */
  equipmentGesture?: () => (row: ProcurementEquipmentRow) => ReactNode;
  /** D-1070 : salle choisie dans « Planifier une réunion », réservée une fois la réunion créée. Un seul fournisseur. */
  meetingRoom?: MeetingRoomGesture;
  /** D-1367 : fenêtre des jours de travail propres à un projet, ouverte depuis son Planning. Un seul fournisseur. */
  projectDays?: (props: ProjectDaysProps) => ReactNode;
  /** D-736 : éditeur d'un modèle de page, fourni par le module des documents à la page des modèles (un seul module le fournit). */
  pageTemplateEditor?: (props: WorkTemplateEditorProps<WorkTemplateOf<'page'>>) => ReactNode;
  /**
   * Mandat D-288, r2-source (RD-3a, D-300) : transcription par le moteur du poste pour le bloc de clôture d'une réunion (un seul
   * module la fournit ; le module « meetings » la lit par `meetingTranscriber()` du registre, sans importer le module qui la fournit).
   */
  meetingTranscriber?: MeetingTranscriber;
  /**
   * Mandat D-288, r3-avant (RD-1b) : encarts d'un module dans le bloc « Avant la séance » de la préparation d'une réunion (test du
   * micro, état du moteur de transcription…). Même contexte que les panneaux de la réunion ; un encart se lit sans écrire.
   */
  meetingPreparationPanels?: MeetingPanel[];
  /** Mandat D-288, s36a2 (S36-a) : encarts d'un module dans la fiche du projet, avant « Clôturer » (dossier du projet…). */
  projectSheetPanels?: ProjectSheetPanel[];
}

/**
 * Mandat D-288, r2-source (RD-3a, D-300) : transcription d'un enregistrement par le moteur du poste, fournie par le module
 * « recordings » au bloc « Préparer le compte rendu » du module « meetings ». Même chaîne que le bouton « Transcrire » : moteur
 * prêt ou préparé, son préparé, aperçu, accord du seul moteur du poste (D-27, R-31). Jamais un service en ligne. Rien n'est lancé
 * sans le geste de la personne (D-300) : l'appelant n'appelle `transcribeOnPoste` qu'après son clic.
 */
export interface MeetingTranscriber {
  transcribeOnPoste(p: {
    recordingId: string;
    language: string | null;
    /** Vrai si la personne a demandé l'annulation (consultée avant l'envoi au moteur). */
    isCancelled: () => boolean;
    onStage: (stage: 'engine' | 'sound' | 'running') => void;
  }): Promise<{ kind: 'done' } | { kind: 'cancelled' }>;
  /** Phrase d'échec pour la personne (mêmes mots que le panneau « Transcription »). */
  failureOf(e: unknown): { message: string; advice: string };
}

/** Mandat D-288, s36a2 : contexte d'un encart de la fiche du projet (le projet affiché ; aucun droit décidé ici). */
export interface ProjectSheetPanelContext {
  project: ProjectContext;
}

/**
 * Mandat D-288, s36a2 (S36-a) : encart d'un module dans la fiche du projet, avant « Clôturer ». Le module
 * ne rend rien quand il n'a rien à proposer. Chaque encart est isolé par une barrière d'erreur.
 */
export interface ProjectSheetPanel {
  key: string;
  order: number;
  render(ctx: ProjectSheetPanelContext): ReactNode;
}

/**
 * Action ajoutée par un module sur l'accueil **sans espace ouvert** (pré-câblage P-2, NOUVEAU-V7-04) : aucun contexte,
 * puisqu'aucun espace n'est ouvert ; le module n'appelle que des méthodes permises sans espace. Chaque action est isolée
 * par une barrière d'erreur : une action en échec n'empêche pas l'accueil de s'afficher.
 */
export interface WelcomeAction {
  key: string;
  order: number;
  render(): ReactNode;
}

/*
 * MANDAT-AUTONOMIE, tranches l3-1 et l3-1b (L3.8-a ; Demande BAO-7-D6) — point d'avancement choisi par « Préparer le rapport »
 * (module « reports ») et repris par l'onglet « Communications » (module « communications ») : les deux modules ne s'importent pas.
 * Le choix est le paramètre d'ouverture de l'onglet (`showTab('communications', { reportId })`, type `TabOpening`), gardé par la page
 * projet avec l'onglet affiché et oublié dès qu'un autre onglet est choisi ; plus aucun état de module (le dépôt `prepareReportOf`
 * est retiré par la coordination à l'intégration, passage décrit par l3-1b). Aucun droit n'est décidé ici : la lecture du point
 * reste `report.get`.
 */
