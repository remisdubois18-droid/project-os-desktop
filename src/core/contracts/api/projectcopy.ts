/**
 * CONTRAT DE MODULE « projectcopy » (D-485) : copie complète et chiffrée d'un projet, déposée dans son dossier. États et raisons d'attendre :
 * `src/core/contracts/project-copy.ts`. Propre au poste : jamais dans le fichier d'un projet, ni au Journal.
 */
import { z } from 'zod';
import type { ProjectCopyState } from '../project-copy';
import { idSchema, type ModuleApi } from './common';

const project = z.strictObject({ projectId: idSchema });

export const projectcopyParams = {
  /** Ce que l'Espace de travail sait de la copie. Ne touche jamais au dossier : la réponse est immédiate, même serveur coupé. */
  'projectcopy.state': project,
  /** « Mettre à jour la copie maintenant » : dépose si le projet a changé, sinon relit en entier la copie en place. */
  'projectcopy.update': project,
  /** La personne quitte ce projet : s'il a changé, sa copie part en fond. */
  'projectcopy.leave': project,
  /** Avis lu : plus signalé. `others` : copies d'un autre état et autre passage ; `lost` : dernière copie disparue. Aucun fichier n'est touché. */
  'projectcopy.acknowledge': project.extend({ what: z.enum(['others', 'lost']) }),
  /** Reprend la clé trouvée dans le dossier, plus récente que cet Espace de travail (`keyRefusal: 'ahead'`). */
  'projectcopy.adoptKey': project,
  /** Met de côté le fichier de clé étranger ou abîmé, sans le détruire, et remet le bon. */
  'projectcopy.restoreKey': project,
  /** Retire, après l'accord de la personne, les clés et copies laissées par d'anciens rattachements. Refusé tant que la copie n'est pas à jour. */
  'projectcopy.clearFormer': project,
};

export interface ProjectcopyResults {
  'projectcopy.state': ProjectCopyState;
  'projectcopy.update': ProjectCopyState;
  'projectcopy.leave': null;
  'projectcopy.acknowledge': ProjectCopyState;
  'projectcopy.adoptKey': ProjectCopyState;
  'projectcopy.restoreKey': ProjectCopyState;
  'projectcopy.clearFormer': ProjectCopyState;
}

export type ProjectcopyApi = ModuleApi<typeof projectcopyParams, ProjectcopyResults>;
