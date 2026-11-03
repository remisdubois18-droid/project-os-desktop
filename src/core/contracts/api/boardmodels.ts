/**
 * CONTRAT DE MODULE « boardmodels » — responsable : chantier T9 (lot T9b : modèles de tableau ; UC-04, UC-05 en partie, UC-37).
 * Les méthodes de ce module sont préfixées par `boardmodel.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un modèle de tableau appartient au **poste et au compte**, pas à un projet : il sert à **créer** un projet. Une table, `board_models`,
 *   **propre au poste** (jamais répliquée, jamais dans le fichier d'un projet) ; aucune méthode n'est captée ni rejouée ;
 * - le contenu (`BoardContent`, `domain/board-model.ts`) ne porte que des **noms et des valeurs, jamais un identifiant** : colonnes (nom, limite),
 *   étiquettes (nom, couleur de la palette), modèles de carte (par noms), au plus 50 cartes d'exemple. Il est validé **strictement** (clé inconnue,
 *   borne dépassée, texte hostile : refus en entier) et pèse 256 Kio au plus ;
 * - `boardmodel.save` **ne lit aucun projet** : l'écran lit le tableau (avec ses droits) et envoie le contenu ; le service le valide et le borne ;
 * - un modèle ne se modifie pas et **ne se supprime jamais** : `boardmodel.archive` / `boardmodel.restore` (idempotentes, D-64) ;
 * - la clé du compte est déduite de la session (jamais un paramètre) : `local` en espace individuel, l'identifiant du compte en équipe ; sans
 *   compte choisi, la lecture rend une liste vide et `available: false`, l'écriture est refusée ;
 * - aucune de ces méthodes n'écrit un événement ni une ligne de projet : rien du projet ne change (D-66).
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
  /** `false` : aucun compte choisi (équipe) — aucune liste, aucune écriture. */
  available: boolean;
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
