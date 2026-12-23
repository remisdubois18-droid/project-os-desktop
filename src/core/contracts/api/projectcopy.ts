/**
 * CONTRAT DE MODULE « projectcopy » (D-485) : copie complète et chiffrée d'un projet, déposée dans son dossier. États et raisons d'attendre :
 * `src/core/contracts/project-copy.ts`. Propre au poste : jamais dans le fichier d'un projet, ni au Journal.
 */
import { z } from 'zod';
import { folderChoiceSchema, folderProofShape, type FolderOpened, type FolderProject, type FolderTaken, type ProjectCopyState, type ProjectKeysReport } from '../project-copy';
import { idSchema, type ModuleApi } from './common';

const project = z.strictObject({ projectId: idSchema });
const newPassword = project.extend({ password: z.string().min(1).max(1024).nullable() });
const shown = z.strictObject({ folderPath: z.string().min(1).max(4096) });
const opened = shown.extend({
  ...folderProofShape,
  /** Signataires inconnus que la personne vient de reconnaître (« C'est bien cette personne »). */
  accepted: z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(40),
});

export const projectcopyParams = {
  /** Ce que l'Espace de travail sait de la copie. Ne touche jamais au dossier : la réponse est immédiate, même serveur coupé. */
  'projectcopy.state': project,
  /** « Mettre à jour la copie maintenant » : dépose si le projet a changé, sinon relit en entier la copie en place. */
  'projectcopy.update': project,
  /** La personne quitte ce projet : s'il a changé, sa copie part en fond. */
  'projectcopy.leave': project,
  /** Avis lu : plus signalé. `others` : copies d'un autre état et autre passage ; `lost` : dernière copie disparue ; `password` : mot de passe parti avec un renouvellement, que la personne ne remet pas. Aucun fichier n'est touché. */
  'projectcopy.acknowledge': project.extend({ what: z.enum(['others', 'lost', 'password']) }),
  /** Reprend la clé trouvée dans le dossier, plus récente que cet Espace de travail (`keyRefusal: 'ahead'`). */
  'projectcopy.adoptKey': project,
  /** Met de côté le fichier de clé étranger ou abîmé, sans le détruire, et remet le bon. */
  'projectcopy.restoreKey': project,
  /** Retire, après l'accord de la personne, les clés et copies laissées par d'anciens rattachements. Refusé tant que la copie n'est pas à jour. */
  'projectcopy.clearFormer': project,
  /** « Partager ce projet… » : mot de passe du projet choisi, changé, ou retiré (`null`). Jamais gardé, ni au Journal. */
  'projectcopy.setPassword': newPassword,
  /** « Changer la clé du projet » : les copies à venir se ferment avec elle, et une nouvelle est déposée. `password` : le nouveau, ou aucun. */
  'projectcopy.changeKey': newPassword,
  /** Clé des projets : projets qui perdraient leur mot de passe, et suite du dernier renouvellement. D'après la base seule. */
  'projectcopy.keys': z.strictObject({}),
  /** Avis lu : les projets tenus par un autre Espace de travail ne sont plus nommés dans la suite du renouvellement. */
  'projectcopy.keysSeen': z.strictObject({}),
  /** Dossier montré par la personne : à quel projet il est, et comment il s'ouvre. Rien n'est déchiffré ni écrit. */
  'projectcopy.look': shown,
  /** Ouvre ce dossier avec la preuve donnée, et relit ses copies. N'écrit rien, ni dans la base ni dans le dossier. */
  'projectcopy.open': opened,
  /** Reprend le projet : créé, mis à jour, ou continué tel qu'il est ici, et rattaché au dossier. Tout est relu avant d'écrire. */
  'projectcopy.take': opened.extend({
    choice: folderChoiceSchema,
    /** Copies que l'écran vient de montrer : elles ne seront plus signalées. */
    seen: z.array(idSchema).max(40),
    motive: z.string().max(2000).optional(),
  }),
};

export interface ProjectcopyResults {
  'projectcopy.state': ProjectCopyState;
  'projectcopy.update': ProjectCopyState;
  'projectcopy.leave': null;
  'projectcopy.acknowledge': ProjectCopyState;
  'projectcopy.adoptKey': ProjectCopyState;
  'projectcopy.restoreKey': ProjectCopyState;
  'projectcopy.clearFormer': ProjectCopyState;
  'projectcopy.setPassword': ProjectCopyState;
  'projectcopy.changeKey': ProjectCopyState;
  'projectcopy.keys': ProjectKeysReport;
  'projectcopy.keysSeen': ProjectKeysReport;
  'projectcopy.look': FolderProject;
  'projectcopy.open': FolderOpened;
  'projectcopy.take': FolderTaken;
}

export type ProjectcopyApi = ModuleApi<typeof projectcopyParams, ProjectcopyResults>;
