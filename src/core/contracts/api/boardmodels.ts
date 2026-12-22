/**
 * CONTRAT DE MODULE « boardmodels » (T9b ; UC-04, UC-05 en partie, UC-37) : un modèle de tableau appartient au poste, pas à un
 * projet ; il ne porte que des noms et des valeurs, jamais un identifiant, et pèse 256 Kio au plus. Il s'archive, il ne se
 * supprime pas (D-64). Aucune méthode n'écrit d'événement ni de ligne de projet (D-66).
 */
import { z } from 'zod';
import { boardContentProblem, contentBytes, modelContentProblem, modelNameProblem, MODEL_CONTENT_MAX_BYTES, type BoardContent } from '../../domain/board-model';
import { idSchema, type ModuleApi } from './common';

export interface BoardModelRecord {
  id: string;
  name: string;
  createdAt: string;
  archivedAt: string | null;
  /** Contenu lisible et valide ; `null` : illisible (ligne forgée ou plus ancienne que la forme actuelle). */
  content: BoardContent | null;
}

export interface BoardModelsState {
  models: BoardModelRecord[];
}

const name = z.string().superRefine((v, ctx) => {
  const problem = modelNameProblem(v);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

const content = z.unknown().superRefine((v, ctx) => {
  const problem = modelContentProblem(v) ?? (boardContentProblem(v) ?? (contentBytes(v) > MODEL_CONTENT_MAX_BYTES ? 'Ce modèle est trop gros (256 Kio au plus).' : null));
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});

export const boardModelParams = {
  'boardmodel.list': z.strictObject({}),
  'boardmodel.save': z.strictObject({ name, content }),
  'boardmodel.archive': z.strictObject({ id: idSchema }),
  'boardmodel.restore': z.strictObject({ id: idSchema }),
};

export interface BoardModelResults {
  'boardmodel.list': BoardModelsState;
  'boardmodel.save': { id: string };
  'boardmodel.archive': { changed: boolean };
  'boardmodel.restore': { changed: boolean };
}

export type BoardModelApi = ModuleApi<typeof boardModelParams, BoardModelResults>;
