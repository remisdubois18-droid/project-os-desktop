/**
 * CONTRAT DE MODULE « templates » (D-738, D-739 ; UC-16, UC-23) : versions précédentes d'un modèle et fichier qui le porte, pour les modèles de projet,
 * de page, de rapport, de sondage, de tâche, de schéma et de message.
 *
 * Aucun modèle n'est créé ni remplacé ici : reprendre une version ou un fichier passe par l'opération ordinaire de chaque modèle (`projecttemplate.update`,
 * `worktemplate.create`…), avec ses contrôles et ses droits.
 */
import { z } from 'zod';
import { TEMPLATE_FAMILIES, type AnyTemplate, type TemplateFamily } from '../../templates';
import { idSchema, type ModuleApi } from './common';

const family = z.enum(TEMPLATE_FAMILIES);
const pathParam = z.string().min(1).max(4096);

export interface TemplateVersion {
  id: number;
  title: string;
  /** Quand et par qui cet état avait été enregistré. */
  savedAt: string;
  savedBy: string;
}

export const templateParams = {
  /** États précédents d'un modèle gardés sur cet ordinateur, le plus récent d'abord. */
  'template.versions': z.strictObject({ family, id: idSchema }),
  'template.readVersion': z.strictObject({ versionId: z.number().int().min(1) }),
  /** Efface pour de bon, sur cet ordinateur, tous les états précédents d'un modèle : un nom retiré du modèle peut y rester (RGPD). */
  'template.forgetVersions': z.strictObject({ family, id: idSchema }),
  /** Écrit le modèle dans un fichier « .posmodele », à reprendre dans un autre Espace de travail. */
  'template.exportFile': z.strictObject({ family, id: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  /** Lit et contrôle un fichier choisi. N'écrit rien. */
  'template.readFile': z.strictObject({ filePath: pathParam }),
};

export interface TemplateResults {
  'template.versions': TemplateVersion[];
  'template.readVersion': TemplateVersion & { family: TemplateFamily; templateId: string; template: AnyTemplate; outline: string };
  'template.forgetVersions': { removed: number };
  'template.exportFile': { path: string; replaced: boolean };
  'template.readFile': { title: string; template: AnyTemplate; outline: string };
}

export type TemplateApi = ModuleApi<typeof templateParams, TemplateResults>;
