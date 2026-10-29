/**
 * Module backend « projectfile » — responsable : chantier F1A (fichier du projet ; UC-42 partiel, UC-03 partiel, UC-37).
 * Aucune migration, aucune table : le module lit les déclarations des autres modules et le schéma de l'espace. Méthodes
 * d'API : `projectfile.*` (contrat : src/core/contracts/api/projectfile.ts), jamais captées (elles agissent sur un fichier
 * de ce poste, et un espace d'équipe ne fabrique ni n'applique).
 */
import type { ProjectFileApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';
import { readProjectFile } from './read';
import { buildProjectFile, isTeamSpace, refusal } from './service';
import { verifyProjectFile } from './verify';
import { applyProjectFile } from './apply';
import { resolve } from 'node:path';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';

export const projectfileModule: BackendModule = {
  id: 'projectfile',
  migrations: [],
  replication: { uncapturedMethods: ['projectfile.*'] },
  createHandlers: (ctx): Handlers<keyof ProjectFileApi & string> => ({
    'projectfile.build': (p) =>
      buildProjectFile({ session: ctx.requireSession(), modules: ctx.app.modules, profile: ctx.app.profile(), projectId: p.projectId, filePath: p.filePath, plain: p.plain }),
    'projectfile.inspect': async (p) => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      const path = resolve(p.filePath);
      const read = await readProjectFile(path);
      return (await verifyProjectFile({ session, modules: ctx.app.modules, profile: ctx.app.profile(), path, read })).inspection;
    },
    'projectfile.apply': async (p) => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      const path = resolve(p.filePath);
      const read = await readProjectFile(path);
      return applyProjectFile({ session, modules: ctx.app.modules, profile: ctx.app.profile(), path, read, expectedSha256: p.expected.bodySha256 });
    },
  }),
};
