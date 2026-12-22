/**
 * CONTRAT DE MODULE « ui » — responsable : Chantier U — Ergonomie (décisions R-50, R-51 ; fiche
 * `docs/chantiers/U-ergonomie.md` ; étude `docs/ergonomie/ADR-U1.md` v3).
 * Les méthodes de ce module sont préfixées par `ui.`. Seul le responsable du module modifie ce fichier.
 * Préférences d'interface du compte courant (menu, « Mon travail », tableaux de bord des projets) et modèles de
 * disposition (« Personne seule », « Essentiel », « Complet », modèle d'équipe proposé, jamais imposé). Une préférence ne donne aucun droit :
 * masquer une rubrique n'est pas une protection, les droits restent contrôlés par le noyau (R-51).
 * Aucune donnée métier, aucune requête « tous projets » ; aucun nom `ui.render` ni `ui.panel` (capacités du courtier
 * des extensions de N). La clé du compte n'est jamais un paramètre : elle est déduite de la session ; aucune méthode ne
 * lit ni n'écrit la disposition d'un autre compte.
 */
import { z } from 'zod';
import { type AnalysesView, type DashboardOverlay, type HomeLayout, type MenuLayout, type ProjectsMarks, UiDocumentSchema, uiLabel, uiScopeSchema } from '../../ui/layout';
import { idSchema, noParams, revSchema, type ModuleApi } from './common';

const teamTemplateRef = z.string().regex(/^team:[A-Za-z0-9-]{1,64}$/, 'Modèle d’équipe inconnu.');

/** Contenu d'un modèle d'équipe : menu et « Mon travail » (les tableaux de bord restent propres à chacun). */
export const UiTemplateDataSchema = z.strictObject({
  menu: UiDocumentSchema.optional(),
  home: UiDocumentSchema.optional(),
});

/** Bornes d'une saisie mise à l'abri : au-delà, elle est refusée et l'espace ne se verrouille pas (rien n'est coupé en silence). */
export const UNSAVED_LABEL_MAX = 300;
export const UNSAVED_VALUE_MAX = 2_000_000;
export const UNSAVED_FIELDS_MAX = 1000;
/** Écran d'où vient la saisie, tel que l'interface le nomme (`Route` de `shell/navigation.ts`) : mots courts seulement. */
const unsavedRouteSchema = z.record(z.string().max(32), z.string().max(200)).refine((r) => Object.keys(r).length <= 8, 'Écran inconnu.');

/** Champ d'une saisie mise à l'abri ; `value` nul : mot de passe ou clé, jamais recopié, à retaper. */
export interface UnsavedField {
  label: string;
  value: string | null;
}
export interface UnsavedCopy {
  id: string;
  /** Écran où la saisie était en cours, en clair (« Projet X »). */
  place: string;
  route: Record<string, string> | null;
  /** Fiche où la saisie était en cours ; `null` : page sans fiche, ou saisie gardée avant V-13. */
  about: UnsavedAbout | null;
  fields: UnsavedField[];
  at: string;
  /** Faux : gardée par une version qui ne notait pas l'auteur (avant V-08) ; elle est montrée à tous plutôt que perdue. */
  authorKnown: boolean;
}

/** Fiche où la personne écrivait (V-13). `method` : brouillon de méthode, `id` = `clé@version` ; les autres : identifiant de l'élément. */
export interface UnsavedAboutRef {
  kind: 'item' | 'meeting' | 'document' | 'method';
  id: string;
}
/** La même fiche, relue au moment de proposer la saisie. */
export interface UnsavedAbout extends UnsavedAboutRef {
  /** `trashed` : supprimée depuis, encore dans la corbeille ; `gone` : introuvable (effacée pour de bon, brouillon archivé). */
  state: 'present' | 'trashed' | 'gone';
  /** Référence d'un élément, version d'un brouillon ; `null` si introuvable. */
  ref: string | null;
  title: string | null;
  projectId: string | null;
}

/** Saisie qui attend ailleurs (V-08) : une autre personne, ou la même sur un autre poste. Son contenu n'est pas rendu ici (`ui.readOtherUnsaved`). */
export interface UnsavedWaiting {
  id: string;
  /** Nom de la personne au moment où elle a écrit. */
  person: string;
  /** Identifiant de la personne : deux personnes peuvent porter le même nom. */
  by: string;
  /** Vrai : la personne de ce poste l'a écrite sur un autre ; elle peut la reprendre ici (`ui.claimUnsaved`). */
  mine: boolean;
  at: string;
}

export const uiParams = {
  /** Préférences du compte courant, toutes portées ; rien d'enregistré : liste vide (le modèle par défaut s'applique). */
  'ui.getPreferences': noParams,
  /** Remplace le document d'une portée pour le compte courant ; couple portée/format contrôlé (ADR-U1 §3.4). */
  'ui.setPreferences': z.strictObject({ scope: uiScopeSchema, data: UiDocumentSchema }),
  /** Efface une portée du compte courant (retour au modèle). */
  'ui.resetPreferences': z.strictObject({ scope: uiScopeSchema }),
  /** Adopte un modèle (fourni, d'équipe ou la disposition de l'espace individuel `local`), en une seule transaction. */
  'ui.adoptTemplate': z.strictObject({ from: z.union([z.literal('personne-seule'), z.literal('essentiel'), z.literal('complet'), z.literal('local'), teamTemplateRef]) }),
  /** Modèles proposés : fournis et d'équipe non retirés ; fait servant au modèle par défaut. */
  'ui.listTemplates': noParams,
  /** Disposition gardée sur ce poste seulement (poste synchronisé avec un autre compte, ADR-U1 §4.3) : table propre au
   * poste, jamais envoyée, vidée à `sync.join` ; refusée quand ce poste enregistre dans l'espace. */
  'ui.setStationPreferences': z.strictObject({ scope: uiScopeSchema, data: UiDocumentSchema }),
  /** Publie ou met à jour un modèle d'équipe (capacité d'administration, ADR-U1 §6.2). */
  'ui.publishTeamTemplate': z.strictObject({ id: idSchema.optional(), rev: revSchema.optional(), name: uiLabel, data: UiTemplateDataSchema }),
  /**
   * Saisies pas encore enregistrées, mises à l'abri dans la base chiffrée juste avant le verrouillage de l'espace (FDP-04, D-465),
   * puis proposées à la réouverture. Propres au poste : jamais dans le Journal, la réplication, le fichier du projet ni les exports.
   */
  'ui.keepUnsaved': z.strictObject({
    place: z.string().trim().min(1).max(UNSAVED_LABEL_MAX),
    route: unsavedRouteSchema.nullable(),
    projectId: idSchema.nullable(),
    about: z.strictObject({ kind: z.enum(['item', 'meeting', 'document', 'method']), id: z.string().min(1).max(200) }).nullable().optional(),
    fields: z.array(z.strictObject({ label: z.string().max(UNSAVED_LABEL_MAX), value: z.string().max(UNSAVED_VALUE_MAX).nullable() })).min(1).max(UNSAVED_FIELDS_MAX),
  }),
  /** Saisies mises à l'abri par la personne de ce poste, sur ce poste, et pas encore écartées ; la plus récente en premier (V-08). */
  'ui.unsaved': noParams,
  /** Saisies d'une autre personne ou d'un autre poste : qui et quand, jamais le contenu (V-08). */
  'ui.unsavedWaiting': noParams,
  /** Reprend sur ce poste une saisie que la même personne a laissée sur un autre ; `FORBIDDEN` pour celle de quelqu'un d'autre. */
  'ui.claimUnsaved': z.strictObject({ id: idSchema }),
  /**
   * Lit la saisie d'une autre personne (ou d'un autre poste), après confirmation à l'écran (choix du propriétaire, 22/12/2026). Rien n'est
   * changé : elle attend toujours son auteur. Il faut avoir l'espace ouvert, donc son verrou.
   */
  'ui.readOtherUnsaved': z.strictObject({ id: idSchema, confirmed: z.literal(true) }),
  /**
   * Écarte une saisie mise à l'abri (reprise, ou plus utile). Sans effet si elle n'existe plus. Celle d'une autre personne : `FORBIDDEN`,
   * sauf `confirmedOther` (confirmée à l'écran) ; la suppression est alors inscrite au Journal, sans le texte.
   */
  'ui.discardUnsaved': z.strictObject({ id: idSchema, confirmedOther: z.literal(true).optional() }),
  /** Retire un modèle d'équipe ; les dispositions adoptées ne changent pas. */
  'ui.retireTeamTemplate': z.strictObject({ id: idSchema, rev: revSchema, reason: z.string().trim().max(500).optional() }),
} as const;

export type UiPreferenceEntry =
  | { scope: 'menu'; data: MenuLayout; rev: number; updatedAt: string; savedOn: 'workspace' | 'station' }
  | { scope: 'home'; data: HomeLayout; rev: number; updatedAt: string; savedOn: 'workspace' | 'station' }
  | { scope: 'projects'; data: ProjectsMarks; rev: number; updatedAt: string; savedOn: 'workspace' | 'station' }
  | { scope: 'analyses'; data: AnalysesView; rev: number; updatedAt: string; savedOn: 'workspace' | 'station' }
  | { scope: `dashboard:${string}`; data: DashboardOverlay; rev: number; updatedAt: string; savedOn: 'workspace' | 'station' };

export interface UiTemplate {
  /** `personne-seule`, `essentiel`, `complet` ou `team:<id>`. */
  ref: string;
  name: string;
  kind: 'provided' | 'team';
  rev: number | null;
  publishedBy: string | null;
  publishedAt: string | null;
  menu: MenuLayout | null;
  home: HomeLayout | null;
}

export interface UiResults {
  'ui.getPreferences': {
    /** Clé du compte (`local` en espace individuel) ; `null` en espace d'équipe sans compte choisi. */
    accountKey: string | null;
    /** Où s'enregistre une disposition sur ce poste (ADR-U1 §4.3) ; `null` sans compte choisi. */
    writesTo: 'workspace' | 'station' | null;
    entries: UiPreferenceEntry[];
    /** Vrai si une disposition de l'espace individuel (`local`) peut être reprise par ce compte. */
    localAvailable: boolean;
  };
  'ui.setPreferences': { scope: string; rev: number; updatedAt: string };
  'ui.resetPreferences': { scope: string };
  'ui.adoptTemplate': { scopes: string[] };
  'ui.listTemplates': { existedBeforeUi: boolean | null; templates: UiTemplate[] };
  'ui.setStationPreferences': { scope: string; updatedAt: string };
  'ui.publishTeamTemplate': UiTemplate;
  'ui.keepUnsaved': { id: string };
  'ui.unsaved': UnsavedCopy[];
  'ui.unsavedWaiting': UnsavedWaiting[];
  'ui.claimUnsaved': null;
  'ui.readOtherUnsaved': UnsavedCopy;
  'ui.discardUnsaved': null;
  'ui.retireTeamTemplate': { id: string; retiredAt: string };
}

export type UiApi = ModuleApi<typeof uiParams, UiResults>;
