/**
 * Module backend « projectfile » — responsable : chantier F1A (fichier du projet ; UC-42 partiel, UC-03 partiel, UC-37).
 * Une seule table, `project_relays` (F3), propre au poste : le module lit sinon les déclarations des autres modules et le schéma de l'espace. Méthodes
 * d'API : `projectfile.*` (contrat : src/core/contracts/api/projectfile.ts), jamais captées (elles agissent sur un fichier
 * de ce poste, et un espace d'équipe ne fabrique ni n'applique).
 */
import type { ProjectFileApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers } from '../types';
import { listProjectFiles } from './list';
import { readProjectFile } from './read';
import { makeJudge } from './judge';
import { refreshOwnFiles } from './refresh';
import { buildProjectFile, isTeamSpace, refusal } from './service';
import { depositProject } from './shared';
import { inspectionForDisplay, verifyProjectFile } from './verify';
import { applyProjectFile } from './apply';
import { projectfileMigrations } from './migrations';
import { extendRelay, givePreview, giveProject, handBackProject, listRelays, reclaimRelay } from './relay';
import { takeProject } from './take';
import { resolve } from 'node:path';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { displayText } from '../../../core/domain/project-file';
import { confirmLentWrite, handedBackOf, lentWriteGate } from './lent-guard';
import { dismissEndNotice, endNotices } from './end-notices';
import { createSelf, listForApi, readSelf, recognizeFromFile, retireForApi } from './signers';

export const projectfileModule: BackendModule = {
  id: 'projectfile',
  migrations: projectfileMigrations,
  // `project_file_out` : trace du dépôt, propre au poste (F2) ; ni le fichier du projet, ni la tête d'historique, ni la relation ne la portent.
  replication: { uncapturedMethods: ['projectfile.*'], stationTables: ['project_relays', 'project_signers'], stationEventKinds: ['project_file_out', 'project_relay_out', 'project_signer_out'] },
  lentWriteGate,
  handedBackOf,
  createHandlers: (ctx): Handlers<keyof ProjectFileApi & string> => ({
    'projectfile.build': (p) =>
      buildProjectFile({ session: ctx.requireSession(), modules: ctx.app.modules, profile: ctx.app.profile(), projectId: p.projectId, filePath: p.filePath, plain: p.plain, secrets: ctx.secrets }),
    'projectfile.inspect': async (p) => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      const path = resolve(p.filePath);
      const read = await readProjectFile(path, makeJudge(session, ctx.secrets));
      return inspectionForDisplay((await verifyProjectFile({ session, modules: ctx.app.modules, profile: ctx.app.profile(), path, read, forUpdate: true })).inspection);
    },
    'projectfile.list': async () => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      return listProjectFiles(session, { profile: ctx.app.profile(), secrets: ctx.secrets });
    },
    'projectfile.deposit': (p) => depositProject({ session: ctx.requireSession(), modules: ctx.app.modules, profile: ctx.app.profile(), projectId: p.projectId, plain: p.plain, secrets: ctx.secrets }),
    'projectfile.relays': () => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      return listRelays(session);
    },
    'projectfile.givePreview': (p) => givePreview({ session: ctx.requireSession(), modules: ctx.app.modules, profile: ctx.app.profile(), projectId: p.projectId }),
    'projectfile.give': (p) => giveProject({ session: ctx.requireSession(), modules: ctx.app.modules, profile: ctx.app.profile(), projectId: p.projectId, plain: p.plain, to: p.to, until: p.until, secrets: ctx.secrets }),
    'projectfile.handBack': (p) => handBackProject({ session: ctx.requireSession(), modules: ctx.app.modules, profile: ctx.app.profile(), projectId: p.projectId, plain: p.plain, secrets: ctx.secrets }),
    'projectfile.reclaim': (p) => reclaimRelay({ session: ctx.requireSession(), projectId: p.projectId, motive: p.motive }),
    'projectfile.confirmLentWrite': (p) => confirmLentWrite(ctx.requireSession(), p),
    'projectfile.endNotices': () => endNotices({ session: ctx.requireSession(), settings: ctx.app.settings, profile: ctx.app.profile(), secrets: ctx.secrets }),
    'projectfile.dismissEndNotice': (p) => dismissEndNotice({ session: ctx.requireSession(), settings: ctx.app.settings, profile: ctx.app.profile(), id: p.id }),
    'projectfile.extend': (p) => extendRelay({ session: ctx.requireSession(), projectId: p.projectId, until: p.until }),
    'projectfile.take': async (p) => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      const path = resolve(p.filePath);
      const read = await readProjectFile(path, makeJudge(session, ctx.secrets));
      const taken = await takeProject({ session, modules: ctx.app.modules, profile: ctx.app.profile(), path, read, expected: p.expected, motive: p.motive });
      return {
        ...taken,
        name: displayText(taken.name),
        origin: { ...taken.origin, workspaceName: displayText(taken.origin.workspaceName) },
        createdBy: { ...taken.createdBy, name: displayText(taken.createdBy.name) },
        authors: taken.authors.map((a) => ({ ...a, name: displayText(a.name) })),
      };
    },
    'projectfile.signer': () => readSelf(ctx.requireSession(), ctx.secrets, ctx.app.profile()),
    'projectfile.createSigner': () => createSelf(ctx.requireSession(), ctx.secrets, ctx.app.profile()),
    'projectfile.signers': () => listForApi(ctx.requireSession()),
    'projectfile.recognize': (p) => recognizeFromFile(ctx.requireSession(), ctx.secrets, resolve(p.filePath), p.name),
    'projectfile.retire': (p) => retireForApi(ctx.requireSession(), ctx.secrets, p.fingerprint),
    'projectfile.refreshOwn': () => refreshOwnFiles(ctx.requireSession(), ctx.secrets, ctx.app.profile()),
    'projectfile.apply': async (p) => {
      const session = ctx.requireSession();
      if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
      const path = resolve(p.filePath);
      const read = await readProjectFile(path, makeJudge(session, ctx.secrets));
      const applied = await applyProjectFile({ session, modules: ctx.app.modules, profile: ctx.app.profile(), path, read, expectedSha256: p.expected.bodySha256, expectedSigner: p.expected.signerFingerprint });
      // Ce que l'écran affiche : les textes venus du fichier sont nettoyés (ce qui est inscrit dans l'espace reste tel que dans le fichier).
      return {
        ...applied,
        name: displayText(applied.name),
        origin: { ...applied.origin, workspaceName: displayText(applied.origin.workspaceName) },
        createdBy: { ...applied.createdBy, name: displayText(applied.createdBy.name) },
        authors: applied.authors.map((a) => ({ ...a, name: displayText(a.name) })),
      };
    },
  }),
};
