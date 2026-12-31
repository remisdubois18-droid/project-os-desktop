/** Navigation interne de l'espace (pas d'URL : application desktop à fenêtre unique). */
import { createContext, useContext } from 'react';

/** Filtre de la liste « Projets » (W5-1, Demande W4-6-D2). */
export type ProjectsFilter = 'active' | 'closed' | 'archived' | 'all';

export type Route =
  /** `filter` : filtre sur lequel « Projets » s'ouvre (« Actifs » sans paramètre). */
  | { kind: 'projects'; filter?: ProjectsFilter | undefined }
  /** `itemId` : fiche d'un objet à ouvrir à l'arrivée (panneaux des modules, P3-7), si l'objet appartient au projet.
   * `returnTo` (mandat D-288, suites-v2, S33 ; ajout de la coordination) : écran où revenir à la fermeture de la fiche ouverte.
   * `anchor` (D-332) : repère de la ligne à montrer dans l'onglet `tab` à l'arrivée (paramètre d'ouverture de l'onglet, `TabOpening`). */
  | { kind: 'project'; projectId: string; tab?: string | undefined; itemId?: string | undefined; returnTo?: 'my-work' | 'all-tasks' | 'all-risks' | 'suppliers' | 'decisions' | 'portfolio-releases' | 'team-review' | undefined; anchor?: string | undefined }
  /** `anchor` (D-332) : repère de la ligne à montrer à l'arrivée dans la rubrique (`useSectionAnchor`) ; sans lui, la rubrique s'ouvre en tête. */
  | { kind: 'section'; key: string; anchor?: string | undefined }
  /** Entrées propres au cadre de l'espace (chantier U, lot U3 ; ajouts) : « Mon travail », « Réunions », « Aide ». */
  | { kind: 'my-work'; /** Élément dont la fiche vient d'être fermée : sa ligne revient à l'écran avec le focus (`return-place.ts`). */ anchor?: string | undefined }
  | { kind: 'meetings' }
  | { kind: 'help' }
  /** Espace « Projet » sans projet choisi (D-348) : liste des projets actifs à ouvrir. */
  | { kind: 'project-choice' };

/**
 * Garde de sortie (MC71-UA-5 ; ajout) : appelée avant de quitter l'écran courant (autre rubrique, projet, nouveau clic
 * sur la rubrique ouverte). Rend `false` pour rester (saisie non enregistrée que la personne garde), tout de suite ou plus tard
 * (W5-1) : la garde affiche elle-même sa confirmation, dans la fenêtre de l'application, et le cadre attend sa réponse. Une seule garde à la fois : la plus récente remplace la précédente.
 */
export type LeaveGuard = () => boolean | Promise<boolean>;

export interface NavigationApi {
  route: Route;
  navigate(route: Route): void;
  /**
   * Nombre de clics sur l'entrée du menu de la rubrique déjà ouverte (R12 du chantier U ; ajout, facultatif). Une
   * rubrique peut le suivre pour revenir à son écran de départ **en gardant ses propres confirmations** (saisie non
   * enregistrée) ; le cadre de l'espace ne recharge jamais la rubrique (revue MC69-U-1). Compteur unique de l'espace,
   * jamais remis à zéro : une rubrique compare la valeur courante à celle lue **à son montage** et ignore celle-ci
   * (MC71-UA-3).
   */
  reselected?: number;
  /**
   * Pose (ou retire, `null`) la garde de sortie de l'écran courant ; facultatif pour les contextes de test. La garde est
   * consultée à chaque changement d'écran et au nouveau clic sur la rubrique ouverte. « Même écran » = même entrée du
   * cadre, même rubrique ou même projet (autre onglet ou élément compris) : la navigation se fait sans consulter ni
   * retirer la garde (`sameScreen`, MC73-UB-1, MC74-UC-2). Un écran retire sa garde à son démontage.
   */
  setLeaveGuard?(guard: LeaveGuard | null): void;
}

/** Filtre demandé par la route (« Actifs » par défaut ou pour toute autre route). */
export function projectsFilterOf(route: Route): ProjectsFilter {
  return route.kind === 'projects' ? (route.filter ?? 'active') : 'active';
}

/** Repère demandé à l'arrivée dans la rubrique `key` (D-332), lu par la rubrique à son montage ; `null` sans repère. */
export function sectionAnchorOf(route: Route, key: string): string | null {
  return route.kind === 'section' && route.key === key ? (route.anchor ?? null) : null;
}

/** Écriture d'un modèle de document, et rubrique où revenir ensuite (D-753) ; sans elle, on revient à la fiche du modèle. */
export const templateAnchor = (versionId: string, back?: { section: string; anchor?: string }): string => `modele-${versionId}${back ? `|${back.section}|${back.anchor ?? ''}` : ''}`;
/** Lecture d'un repère de `templateAnchor`. */
export function readTemplateAnchor(anchor: string | null): { versionId: string; back: Route | null } | null {
  const [head, section, ...rest] = (anchor ?? '').split('|');
  if (!head?.startsWith('modele-')) return null;
  const target = rest.join('|');
  return { versionId: head.slice('modele-'.length), back: section ? { kind: 'section', key: section, ...(target ? { anchor: target } : {}) } : null };
}
/** Repère d'une version de méthode dans « Méthodes » : à lire, ou son brouillon à écrire. */
export const methodAnchor = (m: { key: string; version: string }, mode: 'view' | 'edit'): string => `${mode === 'view' ? 'voir:' : ''}${m.key}@${m.version}`;

/** Repère d'un fournisseur de l'annuaire dans « Fournisseurs et marchés » (D-831) ; un repère nu y désigne un marché, au retour de sa fiche. */
export const supplierAnchor = (id: string): string => `fournisseur-${id}`;
export const readSupplierAnchor = (anchor: string | null): string | null => (anchor?.startsWith('fournisseur-') ? anchor.slice('fournisseur-'.length) : null);

/** Repère d'un rapport dans « Rapports » (D-1545). */
export const reportAnchor = (id: string): string => `rapport-${id}`;
export const readReportAnchor = (anchor: string | null): string | null => (anchor?.startsWith('rapport-') ? anchor.slice('rapport-'.length) : null);

/** Repère de « Ouvrir un export chiffré » (rubrique Sauvegarde), où le Journal conduit aussi. */
export const ENCRYPTED_EXPORT_ANCHOR = 'backup-export-open';

/** Repère de « Demandes » : l'accueil du Studio y ouvre un nouveau formulaire à remplir (D-702). */
export const NEW_FORM_ANCHOR = 'nouveau-formulaire';
/** Repère des formulaires de demande, repliés dans « Demandes » : un brouillon y attend (D-1401). */
export const FORMS_ANCHOR = 'formulaires';

export const NavigationContext = createContext<NavigationApi | null>(null);

export function useNavigation(): NavigationApi {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('NavigationContext manquant');
  return ctx;
}
/** Repère d'un formulaire dans « Demandes » (D-1380) : un repère nu y désigne une demande. */
export const formAnchor = (id: string): string => `formulaire-${id}`;
export const readFormAnchor = (anchor: string | null): string | null => (anchor?.startsWith('formulaire-') ? anchor.slice('formulaire-'.length) : null);

/** Repère d'une réservation et de son jour dans « Salles et matériel » (D-1380) ; un repère nu y désigne une salle ou un matériel. */
export const bookingAnchor = (id: string, day: string): string => `reservation-${id}@${day}`;
export function readBookingAnchor(anchor: string | null): { id: string; day: string } | null {
  const [, id, day] = /^reservation-(.+)@(\d{4}-\d{2}-\d{2})$/.exec(anchor ?? '') ?? [];
  return id !== undefined && day !== undefined ? { id, day } : null;
}
