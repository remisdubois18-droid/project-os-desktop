/**
 * CONTRAT DE MODULE « worktemplates » (D-714 ; UC-16, UC-26) : modèles de page, de rapport, de sondage et de tâche de l'Espace de travail. Un modèle
 * ne cite ni projet, ni personne, ni date (`src/core/work-templates/model.ts`). Il s'archive, il ne se supprime pas (D-64).
 *
 * Ce qu'on en tire est écrit par les opérations ordinaires (`documents.createPage`, `portfolio.saveReport`, `survey.create`, `items.create`) : aucune
 * méthode de création n'existe ici.
 */
import { z } from 'zod';
import { WORK_TEMPLATE_KINDS, WORK_TEMPLATE_TITLE_MAX, workTemplateSchema, type WorkTemplateContent, type WorkTemplateKind } from '../../work-templates/model';
import { idSchema, revSchema, type ModuleApi } from './common';

export interface WorkTemplate {
  id: string;
  title: string;
  kind: WorkTemplateKind;
  /** Nombre de paragraphes, d'encarts, de questions ou d'éléments. */
  parts: number;
  archived: boolean;
  /** Proposé à toute l'équipe (D-660) ; sinon il reste sur l'ordinateur de son auteur. */
  shared: boolean;
  updatedAt: string;
  updatedBy: string;
  rev: number;
}

const title = z.string().trim().min(1, 'Le nom est obligatoire.').max(WORK_TEMPLATE_TITLE_MAX);

export const workTemplateParams = {
  /** Par nom, sans leur contenu ; les archivés seulement sur demande. */
  'worktemplate.list': z.strictObject({ kind: z.enum(WORK_TEMPLATE_KINDS).optional(), includeArchived: z.boolean().optional() }),
  'worktemplate.read': z.strictObject({ id: idSchema }),
  'worktemplate.create': z.strictObject({ title, content: workTemplateSchema }),
  /** Renomme ou remplace le contenu ; `rev` (révision lue) évite d'écraser un changement plus récent. La sorte ne change pas. */
  'worktemplate.update': z.strictObject({ id: idSchema, title: title.optional(), content: workTemplateSchema.optional(), rev: revSchema }),
  'worktemplate.archive': z.strictObject({ id: idSchema, archived: z.boolean() }),
  /** Propose à toute l'équipe un modèle resté sur cet ordinateur (D-660). */
  'worktemplate.share': z.strictObject({ id: idSchema }),
};

export interface WorkTemplateResults {
  'worktemplate.list': WorkTemplate[];
  'worktemplate.read': WorkTemplate & { content: WorkTemplateContent };
  'worktemplate.create': WorkTemplate;
  'worktemplate.update': WorkTemplate;
  'worktemplate.archive': WorkTemplate;
  'worktemplate.share': WorkTemplate;
}

export type WorkTemplateApi = ModuleApi<typeof workTemplateParams, WorkTemplateResults>;
