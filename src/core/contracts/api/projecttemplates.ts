/**
 * CONTRAT DE MODULE « projecttemplates » (D-695 ; UC-04, UC-05) : modèles de projet de l'Espace de travail. Un modèle ne porte ni date ni nom de
 * personne (`src/core/project-templates/model.ts`) ; il n'est la donnée d'aucun projet. Il s'archive, il ne se supprime pas (D-64).
 *
 * Le projet qu'on en tire est écrit par les opérations ordinaires d'un projet neuf : aucune méthode de création n'existe ici.
 */
import { z } from 'zod';
import { PROJECT_TEMPLATE_TITLE_MAX, projectTemplateSchema, type ProjectTemplateContent } from '../../project-templates/model';
import { idSchema, revSchema, type ModuleApi } from './common';

export interface ProjectTemplate {
  id: string;
  title: string;
  methodKey: string;
  methodName: string;
  /** Nombre d'éléments. */
  items: number;
  archived: boolean;
  /** Proposé à toute l'équipe (D-660) ; sinon il reste sur l'ordinateur de son auteur. */
  shared: boolean;
  updatedAt: string;
  updatedBy: string;
  rev: number;
}

const title = z.string().trim().min(1, 'Le nom est obligatoire.').max(PROJECT_TEMPLATE_TITLE_MAX);

export const projectTemplateParams = {
  /** Par nom, sans leur contenu ; les archivés seulement sur demande. */
  'projecttemplate.list': z.strictObject({ includeArchived: z.boolean().optional() }),
  'projecttemplate.read': z.strictObject({ id: idSchema }),
  'projecttemplate.create': z.strictObject({ title, content: projectTemplateSchema }),
  /** Renomme ou recompose ; `rev` (révision lue) évite d'écraser un changement plus récent. La méthode ne change pas. */
  'projecttemplate.update': z.strictObject({ id: idSchema, title: title.optional(), content: projectTemplateSchema.optional(), rev: revSchema }),
  'projecttemplate.archive': z.strictObject({ id: idSchema, archived: z.boolean() }),
  /** Propose à toute l'équipe un modèle resté sur cet ordinateur (D-660). */
  'projecttemplate.share': z.strictObject({ id: idSchema }),
};

export interface ProjectTemplateResults {
  'projecttemplate.list': ProjectTemplate[];
  'projecttemplate.read': ProjectTemplate & { content: ProjectTemplateContent };
  'projecttemplate.create': ProjectTemplate;
  'projecttemplate.update': ProjectTemplate;
  'projecttemplate.archive': ProjectTemplate;
  'projecttemplate.share': ProjectTemplate;
}

export type ProjectTemplateApi = ModuleApi<typeof projectTemplateParams, ProjectTemplateResults>;
