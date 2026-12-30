/**
 * CONTRAT « assistantSettings » : classes de données qui peuvent partir vers un service d'IA (textes longs, personnes,
 * montants). Par défaut aucune ; une classe cochée ne part qu'après un accord donné pour la connexion qui la nomme.
 * Gestionnaires : module `providers`. L'aperçu de chaque demande dit ce qui a été retiré avant l'envoi.
 */
import { z } from 'zod';
import { DATA_CLASS_KEYS, type DataClassKey } from '../../providers/data-classes';
import { RULE_WORD_CHARS, RULE_WORDS_MAX, type ProjectAiRules } from '../../providers/project-rules';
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
  /** Règles de l'IA d'un projet (D-1010 à D-1012), et pourquoi la personne ne peut pas les changer. */
  'assistantSettings.projectRules': z.strictObject({ projectId: idSchema }),
  /** Remplace ces règles. Réservé au responsable d'un projet d'équipe. Réglage identique : rien n'est écrit. */
  'assistantSettings.setProjectRules': z.strictObject({ projectId: idSchema, onlineForbidden: z.boolean(), alwaysPreview: z.boolean(), words: z.array(z.string().max(RULE_WORD_CHARS * 2)).max(RULE_WORDS_MAX * 2) }),
};

export interface ProjectAiRulesState extends ProjectAiRules {
  projectId: string;
  /** Pourquoi ces règles ne se changent pas ici ; `null` : elles se changent. */
  locked: string | null;
}

/** Une classe et son état dans le réglage. */
export interface DataClassState {
  key: DataClassKey;
  label: string;
  description: string;
  /** Cochée dans le réglage de ce poste. */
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
  /** Connexions activées dont l'accord nomme l'assistant Projet. */
  accords: DataClassAccordState[];
}

interface AssistantSettingsResults {
  'assistantSettings.dataClasses': DataClassesState;
  'assistantSettings.setDataClasses': DataClassesState;
  'assistantSettings.acceptDataClasses': DataClassesState;
  'assistantSettings.projectRules': ProjectAiRulesState;
  'assistantSettings.setProjectRules': ProjectAiRulesState;
}

export type AssistantSettingsApi = ModuleApi<typeof assistantSettingsParams, AssistantSettingsResults>;
