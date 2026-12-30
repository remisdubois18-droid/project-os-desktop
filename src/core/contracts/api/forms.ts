/**
 * CONTRAT DE MODULE « forms » (D-702 à D-704) : formulaires à faire remplir par quelqu'un qui n'a pas Project OS.
 *
 * - Un formulaire crée une demande du portefeuille (`projectId` nul) ou un élément d'un projet. Une fois un fichier à envoyer enregistré, il ne se
 *   modifie plus : les réponses qui reviennent doivent se lire. Une copie reste possible.
 *   La forme envoyée est gardée à part : les réponses se lisent avec elle seule.
 * - La réponse vient de l'extérieur. `form.readResponse` la lit sans rien écrire ; `form.acceptResponse` crée la fiche que la personne a relue, et
 *   refuse si le fichier a changé depuis (`digest`). Le contenu créé passe par les contrôles ordinaires des demandes et des éléments.
 */
import { z } from 'zod';
import type { FieldValues, Id, Timestamp } from '../entities';
import type { Issue } from '../errors';
import { FORM_TITLE_MAX, FormDefinitionSchema, type FormDefinition } from '../../forms/model';
import { fieldValuesSchema, idSchema, revSchema, type ModuleApi } from './common';

export const FORMS_PER_PLACE_MAX = 100;
/** Ce qui s'envoie : une page à ouvrir dans un navigateur, ou un classeur Excel. */
export const FORM_FILE_KINDS = ['page', 'workbook'] as const;
export type FormFileKind = (typeof FORM_FILE_KINDS)[number];
export const FORM_FILE_EXTENSIONS: Record<FormFileKind, string> = { page: 'html', workbook: 'xlsx' };

/** Apparence de la page à remplir (D-757) ; sans choix, la première. */
export const FORM_PAGE_LOOKS = ['sheet', 'cards', 'columns'] as const;
export type FormPageLook = (typeof FORM_PAGE_LOOKS)[number];

export interface FormRecord {
  id: Id;
  /** `null` : formulaire de demande, hors de tout projet. */
  projectId: Id | null;
  title: string;
  /** `null` : contenu illisible. */
  definition: FormDefinition | null;
  /** Pourquoi il ne peut plus servir tel quel (rubrique ou type retiré de la méthode) ; `null` : il est bon. */
  problem: string | null;
  /** Un fichier à envoyer a été enregistré : le formulaire ne se modifie plus. */
  sentAt: Timestamp | null;
  /** Réponses classées. */
  received: number;
  /** Une même réponse classée par plusieurs personnes avant d'avoir échangé : ses fiches, la plus ancienne d'abord (D-1214). */
  twins: FiledAnswer[][];
  rev: number;
  updatedAt: Timestamp;
}

/** Fiche née d'une réponse. `by` : qui l'a classée. */
export interface FiledAnswer {
  id: Id;
  ref: string;
  title: string;
  by: string;
}

/** Réponse lue, pas encore classée. */
export interface FormResponsePreview {
  formId: Id;
  formTitle: string;
  digest: string;
  respondentName: string;
  /** Fiche proposée, à relire. */
  title: string;
  fields: FieldValues;
  /** Réponses mises de côté parce qu'elles ne conviennent pas à leur question. */
  setAside: Issue[];
  /** Réponses qu'aucun champ de la fiche ne reçoit, à recopier si la personne y tient. */
  unplaced: string[];
  /** Réponses que le fichier porte pour des questions que le formulaire n'a pas. */
  unknown: number;
  /** Le même contenu a déjà été classé, le jour dit. */
  alreadyAt: Timestamp | null;
  /** La fiche qui en est née, si elle est encore là ; `null` pour une demande. */
  already: FiledAnswer | null;
}

const pathParam = z.string().min(1).max(4096);
const place = z.strictObject({ projectId: idSchema.nullable() });
const known = z.strictObject({ id: idSchema, rev: revSchema });

export const formsParams = {
  'form.list': place,
  'form.save': z.strictObject({ projectId: idSchema.nullable(), id: idSchema.optional(), rev: revSchema.optional(), definition: FormDefinitionSchema }),
  'form.remove': known,
  'form.restore': z.strictObject({ id: idSchema }),
  'form.exportFile': z.strictObject({ id: idSchema, kind: z.enum(FORM_FILE_KINDS), look: z.enum(FORM_PAGE_LOOKS).optional(), targetPath: pathParam, overwrite: z.boolean().optional() }),
  // Lit seulement. Le formulaire se retrouve par la clé du fichier, parmi ceux de `projectId`.
  'form.readResponse': z.strictObject({ projectId: idSchema.nullable(), filePath: pathParam }),
  'form.acceptResponse': z.strictObject({
    formId: idSchema,
    filePath: pathParam,
    digest: z.string().regex(/^[0-9a-f]{64}$/),
    title: z.string().trim().min(1, 'L’intitulé est obligatoire.').max(FORM_TITLE_MAX),
    fields: fieldValuesSchema,
    /** La personne sait que ce contenu est déjà classé, et le veut une seconde fois. */
    again: z.literal(true).optional(),
  }),
};

export interface FormsResults {
  'form.list': FormRecord[];
  'form.save': FormRecord;
  'form.remove': { id: Id };
  'form.restore': FormRecord;
  'form.exportFile': { path: string; replaced: boolean };
  'form.readResponse': FormResponsePreview;
  'form.acceptResponse': { id: Id; ref: string };
}

export type FormsApi = ModuleApi<typeof formsParams, FormsResults>;
