/** États de l'éditeur de brouillon, réunis par responsabilité (RCI-10) : l'enregistrement et ses refus, les fenêtres, l'endroit affiché. */
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import type { Issue } from '../../../core/contracts/errors';
import type { ApiError } from '../../api/client';
import type { MapItem } from '../../../core/studio/method-map';
import { INITIAL_PLACE, type EditorTab, type SettingsPlace } from './paths';
import type { TemplateImpact } from './PublishDialog';
import type { RevealRequest } from './reveal-context';
import type { EditorMode } from './settings-groups';
import type { PanelFocusRequest } from './StepPanel';

export interface DraftWork {
  /** Dernière définition enregistrée, sous sa forme canonique. */
  saved: string;
  /**
   * stu-T5a : empreinte du brouillon tel qu'il a été lu ou enregistré ici ; envoyée à l'enregistrement (jamais d'écrasement silencieux d'une
   * modification faite ailleurs entre-temps).
   */
  baseChecksum: string | null;
  conflict: MethodVersionRecord | null;
  conflictError: ApiError | null;
  /** Problèmes rendus par le noyau : structure de la méthode et blocs de modules (EC-15), la même source que pour la publication. */
  issues: Issue[];
  validating: boolean;
  impact: TemplateImpact[] | null;
  impactError: ApiError | null;
  error: ApiError | null;
  /** Geste que `error` a arrêté : le titre du message le nomme. */
  failed: 'save' | 'publish' | 'archive';
  busy: boolean;
}

export const INITIAL_WORK: DraftWork = {
  saved: '',
  baseChecksum: null,
  conflict: null,
  conflictError: null,
  issues: [],
  validating: false,
  impact: null,
  impactError: null,
  error: null,
  failed: 'save',
  busy: false,
};

export interface DraftWindows {
  publishing: boolean;
  /** Essai à l'écran (UC-12) : fenêtre ouverte, et marque de la dernière définition essayée (rappel avant publication). */
  trying: boolean;
  tried: string | null;
  archiving: boolean;
  /** Erreur propre à la fenêtre d'archivage (constat 17) : jamais celle d'un enregistrement refusé plus tôt. */
  archiveError: ApiError | null;
  /** Fermeture de la fenêtre (SM-10, ARB-R-17) : dialogue à trois choix, ouvert quand le processus principal le demande. */
  closeAsk: boolean;
  /** Étape dont le retrait attend une confirmation. */
  removing: string | null;
}

export const NO_WINDOW: DraftWindows = { publishing: false, trying: false, tried: null, archiving: false, archiveError: null, closeAsk: false, removing: null };

export interface DraftView {
  /** ERG-01, D-763 : le schéma de la méthode à l'ouverture, ou les réglages avancés, une seule fiche ouverte par partie (`place`). */
  mode: EditorMode;
  tab: EditorTab;
  typeIndex: number;
  workflowIndex: number;
  place: SettingsPlace;
  selectedStep: string | null;
  /** Case choisie dans le schéma (D-763) ; `null` : l'étape `selectedStep`. */
  picked: MapItem | null;
  timelineFocus: string | null;
  panelFocus: PanelFocusRequest | null;
  /** Champ à déplier dans la liste affichée (un problème ou un lien y mène) ; `n` distingue deux demandes de suite. */
  fieldReveal: { index: number; n: number } | null;
  /** Chemin à montrer aux lignes repliées plus profondes (prérequis d'un jalon) : voir `reveal-context.ts`. */
  reveal: RevealRequest | null;
}

export const INITIAL_VIEW: DraftView = {
  mode: 'simple',
  tab: 'general',
  typeIndex: 0,
  workflowIndex: 0,
  place: INITIAL_PLACE,
  selectedStep: null,
  picked: null,
  timelineFocus: null,
  panelFocus: null,
  fieldReveal: null,
  reveal: null,
};
