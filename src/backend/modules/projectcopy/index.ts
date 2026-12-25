/**
 * Module backend « projectcopy » — responsable : chantier etat-depose (D-485). La clé de chaque dossier de projet et sa copie chiffrée,
 * déposée toute seule. Méthodes d'API : `projectcopy.*` (contrat : src/core/contracts/api/projectcopy.ts).
 */
import { userInfo } from 'node:os';
import type { ProjectcopyApi } from '../../../core/contracts/api/projectcopy';
import { PosError } from '../../../core/contracts/errors';
import { awayFromQueue, inBackground } from '../../shared/call-place';
import { stationIdIn } from '../../workspace/lock';
import { ASIDE_TABLE, dropAside, FILES_ASIDE_TABLE, purgeAside, ROWS_ASIDE_TABLE } from '../../workspace/aside-events';
import { attachProjectKeys } from '../../workspace/project-keys';
import type { WorkspaceSession } from '../../workspace/session';
import { projectFolderService } from '../projectfolder/index';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { withdraw } from './clear';
import { COPY_TIMES, ProjectCopies } from './deposit';
import { ProjectKeys } from './keys';
import { projectcopyMigrations } from './migrations';
import { refuseCrowded, renewEveryKey } from './projects-key';
import { ProjectTakeOver } from './take-over';
import { eraseVersions, VERSIONS_TABLE } from './versions';

export const projectKeysOf = (s: WorkspaceSession): ProjectKeys => s.service('projectcopy', () => new ProjectKeys(s, projectFolderService(s).access));

/** Compte du système, comme dans le verrou de l'Espace de travail (D-471) ; illisible : le nom du profil. Jamais le nom de l'ordinateur. */
function accountOf(ctx: ModuleContext): string {
  let account = '';
  try {
    account = userInfo().username;
  } catch {
    /* compte illisible : rare */
  }
  return (account.trim() || ctx.app.profile().name).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').slice(0, 256) || '?';
}

/** Dépôts d'un Espace de travail ouvert ; aucun tant que l'application ne l'a pas rattaché. */
const live = new WeakMap<WorkspaceSession, ProjectCopies>();

export function projectCopiesOf(s: WorkspaceSession, ctx: ModuleContext): ProjectCopies {
  return s.service('projectcopy-deposits', () => {
    const { modules, opts } = ctx.app;
    const copies = new ProjectCopies(s, projectFolderService(s).access, projectKeysOf(s), { modules, secrets: ctx.secrets, profile: () => ctx.app.profile(), stationId: stationIdIn(opts.settingsDir), account: accountOf(ctx) });
    live.set(s, copies);
    return copies;
  });
}

const takeOverOf = (s: WorkspaceSession, ctx: ModuleContext): ProjectTakeOver =>
  s.service('projectcopy-take-over', () => new ProjectTakeOver(s, { modules: ctx.app.modules, secrets: ctx.secrets, profile: () => ctx.app.profile(), account: accountOf(ctx) }, projectFolderService(s), projectKeysOf(s), projectCopiesOf(s, ctx)));

function createProjectcopyHandlers(ctx: ModuleContext): Handlers<keyof ProjectcopyApi & string> {
  const copies = () => projectCopiesOf(ctx.requireSession(), ctx);
  /** Un dépôt attend la fin d'une opération en plusieurs étapes : demandé par elle, il l'attendrait sans fin. */
  const outside = (): ProjectCopies => {
    if (ctx.requireSession().inBatch) throw new PosError('CONFLICT', 'Une opération en plusieurs étapes est en cours : réessayez dans un instant. Rien n’a changé.');
    return copies();
  };
  return {
    'projectcopy.state': (p) => copies().state(p.projectId),
    'projectcopy.update': (p) => outside().answer(p.projectId, copies().update(p.projectId)),
    'projectcopy.leave': (p) => {
      copies().leave(p.projectId);
      return null;
    },
    'projectcopy.acknowledge': (p) => copies().acknowledge(p.projectId, p.what),
    'projectcopy.adoptKey': (p) => outside().answer(p.projectId, copies().adoptKey(p.projectId)),
    'projectcopy.restoreKey': (p) => outside().answer(p.projectId, copies().restoreKey(p.projectId)),
    'projectcopy.clearFormer': (p) => awayFromQueue(() => outside().clearFormer(p.projectId)),
    // Attendus jusqu'au bout : la personne donnera ce mot de passe, elle doit savoir s'il est en place.
    'projectcopy.setPassword': (p) => awayFromQueue(() => outside().setPassword(p.projectId, p.password)),
    'projectcopy.changeKey': (p) => awayFromQueue(() => outside().changeKey(p.projectId, p.password)),
    'projectcopy.keys': () => copies().keysReport(),
    'projectcopy.keysSeen': () => copies().keysSeen(),
    'projectcopy.look': (p) => takeOverOf(ctx.requireSession(), ctx).look(p.folderPath),
    'projectcopy.open': (p) => takeOverOf(ctx.requireSession(), ctx).open(p),
    'projectcopy.take': (p) => {
      outside();
      return takeOverOf(ctx.requireSession(), ctx).take(p);
    },
  };
}

/** Effacement définitif : les fichiers de ces versions quitteront le dossier du projet. */
function leaveFolder(session: WorkspaceSession, projectId: string, itemIds: readonly string[]): void {
  const { access } = projectFolderService(session);
  eraseVersions(session.db, projectId, itemIds, projectKeysOf(session).otherRings(projectId, ''), access.kept(projectId)?.folder_id ?? null);
}

export const projectcopyModule: BackendModule = {
  id: 'projectcopy',
  migrations: projectcopyMigrations,
  createHandlers: createProjectcopyHandlers,
  onSessionOpen: (session) => {
    const keys = projectKeysOf(session);
    const { access } = projectFolderService(session);
    attachProjectKeys(session.db, {
      onSheet: (sheet) => keys.onSheet(sheet),
      beforeRenewal: () => refuseCrowded(session.db),
      renewIn: (copy) => copy.transaction(() => renewEveryKey(copy, session.now())),
      afterRenewal: () => {
        live.get(session)?.renewed();
        keys.placeSoon();
      },
    });
    access.onErase = (projectId, itemIds) => leaveFolder(session, projectId, itemIds);
    // Posé avant le premier retrait repris à l'ouverture.
    access.clearCopies = (target) => {
      const run = () => withdraw(session, access, keys, target);
      return awayFromQueue(() => live.get(session)?.exclusive(() => target, run) ?? run());
    };
    inBackground(() => void keys.atOpen().catch(() => undefined));
  },
  onWorkspaceReady: (session, ctx) => projectCopiesOf(session, ctx).start(),
  beforeClose: async (session, hurry) => live.get(session)?.settle(hurry ? COPY_TIMES.lockMs : COPY_TIMES.closeMs),
  purgeItemData: (session, { projectId, itemIds }) => {
    // Fichiers mis de côté ; les versions, elles, sont déjà parties (`onErase`).
    leaveFolder(session, projectId, itemIds);
    return purgeAside(session.db, projectId, itemIds);
  },
  onTrashPurged: (session, projectId) => dropAside(session.db, projectId),
  /**
   * Projet effacé : son dossier d'aujourd'hui est nettoyé avec sa fiche (`clearCopies`). Ici, ses anciens dossiers, quittés sans être
   * rangés (dossier perdu, puis repris ailleurs) : clés et copies y seront retirées aussi, dès qu'ils répondent.
   */
  purgeProjectData: (session, projectId) => {
    const { access } = projectFolderService(session);
    const { db } = session;
    const rows = db.all<{ folder_id: string; folder: string; real_folder: string }>(
      `SELECT folder_id, folder, real_folder FROM project_copy_folders c WHERE of_project = ?
       AND NOT EXISTS (SELECT 1 FROM project_folder_removals r WHERE r.of_project = c.of_project AND r.whole = 1 AND (r.folder_id = c.folder_id OR r.folder = c.folder))`,
      projectId,
    );
    for (const row of rows) access.noteRemoval({ project_id: projectId, ...row, created_dirs: '["app"]' }, [], true);
    return ['project_copies', 'project_copy_folders', VERSIONS_TABLE, ASIDE_TABLE, ROWS_ASIDE_TABLE, FILES_ASIDE_TABLE].reduce((n, table) => n + db.run(`DELETE FROM ${table} WHERE of_project = ?`, projectId).changes, 0);
  },
  replication: { stationTables: ['project_copy_keys', 'project_copy_own_signatures', 'project_copies', 'project_copy_folders', VERSIONS_TABLE, 'project_takes_begun', ASIDE_TABLE, ROWS_ASIDE_TABLE, FILES_ASIDE_TABLE], uncapturedMethods: ['projectcopy.*'] },
};
