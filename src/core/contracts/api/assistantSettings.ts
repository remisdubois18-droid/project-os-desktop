/**
 * CONTRAT « assistantSettings » — responsable : chantier AP-T15 (UC-41, tranche T15 du plan des assistants ; D-253).
 * Réglage des données envoyées à un service d'IA : l'administrateur choisit les classes de données qui peuvent partir
 * (« textes longs », « personnes », « montants » ; décision D3 du propriétaire), pour l'espace (Q-AP-2). Méthodes
 * préfixées par `assistantSettings.` ; gestionnaires : module `providers`. Seul le responsable modifie ce fichier.
 *
 * Règles :
 * - **par défaut, aucune classe** : un réglage absent, illisible ou inconnu vaut le plus strict ;
 * - une classe cochée ne part vers une connexion qu'après un **accord donné pour cette connexion** qui la nomme
 *   (`acceptDataClasses`, D6) ; décocher une classe retire cette classe de tous les accords ; l'accord tombe aussi si
 *   la destination change ou si l'accord général de la connexion est retiré ou renouvelé ;
 * - **en équipe, le réglage n'est pas encore répliqué** (`stationOnly`) : il vaut pour ce poste seulement, et un poste
 *   où il n'a pas été fait n'envoie aucune des trois classes ;
 * - seul l'assistant « Projet — questions et point » est concerné ; l'aperçu de chaque demande (`providers.askPreview`)
 *   dit ce qui a été retiré avant l'envoi et montre le corps exact.
 */
import { z } from 'zod';
import { DATA_CLASS_KEYS, type DataClassKey } from '../../providers/data-classes';
import { idSchema, noParams, type ModuleApi } from './common';

const classList = z
  .array(z.enum(DATA_CLASS_KEYS))
  .max(DATA_CLASS_KEYS.length)
  .refine((keys) => new Set(keys).size === keys.length, 'Une classe figure deux fois.');

export const assistantSettingsParams = {
  /** Réglage en vigueur sur ce poste et accords par connexion (lecture). */
  'assistantSettings.dataClasses': noParams,
  /**
   * Remplace le réglage par **exactement** ces classes (liste vide : le minimum seul). Réglage identique : rien n'est
   * écrit. Une classe retirée est aussi retirée de tous les accords par connexion.
   */
  'assistantSettings.setDataClasses': z.strictObject({ classes: classList }),
  /**
   * Accord d'une connexion pour **exactement** ces classes (liste vide : accord retiré). Refusé pour une classe que le
   * réglage ne coche pas, pour une connexion sans accord général en vigueur, ou qui ne nomme pas l'assistant Projet.
   */
  'assistantSettings.acceptDataClasses': z.strictObject({ configId: idSchema, classes: classList, consent: z.literal(true) }),
};

/** Une classe et son état dans le réglage. */
export interface DataClassState {
  key: DataClassKey;
  label: string;
  description: string;
  /** Cochée par l'administrateur sur ce poste. */
  allowed: boolean;
}

/** Accord par classe d'une connexion activée qui nomme l'assistant Projet. */
export interface DataClassAccordState {
  configId: string;
  label: string;
  destination: string;
  sendsOutside: boolean;
  /** Classes cochées que l'accord de cette connexion couvre. */
  covered: DataClassKey[];
  /** Classes cochées non couvertes : les demandes de l'assistant Projet par cette connexion sont refusées avant tout envoi. */
  missing: DataClassKey[];
  /** Auteur et date de l'accord par classe en vigueur ; `null` sans accord valable. */
  by: string | null;
  at: string | null;
}

export interface DataClassesState {
  classes: DataClassState[];
  /** Dernier réglage enregistré ; `null` : jamais réglé sur ce poste (le plus strict s'applique). */
  setAt: string | null;
  setBy: string | null;
  /** Espace d'équipe : le réglage n'est pas répliqué, il vaut pour ce poste seulement. */
  stationOnly: boolean;
  /** Connexions activées dont l'accord nomme l'assistant Projet ; vide si le compte ne lit pas les connexions. */
  accords: DataClassAccordState[];
}

interface AssistantSettingsResults {
  'assistantSettings.dataClasses': DataClassesState;
  'assistantSettings.setDataClasses': DataClassesState;
  'assistantSettings.acceptDataClasses': DataClassesState;
}

export type AssistantSettingsApi = ModuleApi<typeof assistantSettingsParams, AssistantSettingsResults>;
