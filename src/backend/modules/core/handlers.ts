/** Gestionnaires de l'API du noyau : traduction directe vers les services. */
import { PosError } from '../../../core/contracts/errors';
import type { ApiParsedParams, CoreApi } from '../../../core/contracts/api';
import type { ProjectDetail, ProjectSummary } from '../../../core/contracts/entities';
import { fileChecksFinished } from '../../workspace/file-checks';
import { onShares } from '../../workspace/share-run';
import { shippedComponents } from '../../app/shipped-components';
import type { Handlers, ModuleContext } from '../types';

export function createCoreHandlers(ctx: ModuleContext): Handlers<keyof CoreApi & string> {
  const s = () => ctx.requireSession();
  /** F3D (C5) : le signal « copie rendue », rempli par **une seule requête** pour tous les projets ; absent sinon. */
  const withHandedBack = <T extends { id: string }>(session: ReturnType<typeof s>, rows: T[]): T[] => {
    const back = session.handedBackProvider?.(session);
    if (!back || back.size === 0) return rows;
    return rows.map((r) => {
      const b = back.get(r.id);
      return b ? { ...r, handedBack: { to: b.to, at: b.at } } : r;
    });
  };

  /** D-535 : droits de la personne dans un projet partagé avec son équipe ; rien n'est ajouté sinon. */
  const withTeamRights = <T extends { id: string }>(session: ReturnType<typeof s>, project: T): T => {
    const teamRights = session.teamRightsOf?.(session, project.id);
    return teamRights ? { ...project, teamRights } : project;
  };

  /** `projects.list` : projets de l'espace, avec le signal « copie rendue » et les droits d'équipe. */
  const projectsList = (p: ApiParsedParams<'projects.list'>): ProjectSummary[] => withHandedBack(s(), s().projects.list(p ?? {})).map((r) => withTeamRights(s(), r));

  /** `projects.get` : le détail, avec les mêmes signaux. */
  const projectDetail = (id: string): ProjectDetail => {
    const session = s();
    const detail = session.projects.detail(id);
    const back = session.handedBack(id);
    const project = withTeamRights(session, back ? { ...detail.project, handedBack: { to: back.to, at: back.at } } : detail.project);
    return project === detail.project ? detail : { ...detail, project };
  };

  return {
    'app.info': () => ctx.app.info(),
    'app.components': () => shippedComponents(),
    'app.startup': () => ctx.app.startupStatus(),
    'profile.get': () => ctx.app.profile(),
    'profile.update': (p) => ctx.app.updateProfile(p.name, p.acknowledged),
    'profile.nameStatus': () => ctx.app.nameStatus(),
    'profile.confirmName': () => ctx.app.confirmName(),

    'workspace.current': () => ctx.app.currentInfo(),
    'workspace.recent': () => ctx.app.recent(),
    'workspace.suggestDirectory': (p) => ctx.app.suggestDirectory(p.name),
    'workspace.create': async (p) => {
      // SAP-07 (audit du 21/12/2026) : dans l'application de bureau, un nouvel espace a toujours un mot de passe — l'écran
      // l'exige, le pont aussi ; sans lui la clé ne serait gardée que sur ce poste. Les bancs d'essai hors bureau gardent
      // la création sans mot de passe (espace antérieur au chiffrement simulé).
      if (p.password === undefined && ctx.app.opts.desktop) {
        throw new PosError('VALIDATION', 'Un nouvel Espace de travail a toujours un mot de passe : il sert à le rouvrir sur un autre poste et protège ses données. Choisissez-en un.', { field: 'password' });
      }
      await ctx.app.settleModules();
      return ctx.app.createWorkspace(p.directory, p.name, p.password, p.rememberOnStation === true);
    },
    'workspace.open': (p) =>
      ctx.app.openWorkspace(p.directory, {
        ...(p.takeOverLock ? { takeOverLock: p.takeOverLock } : {}),
        ...(p.documentsFolderPath ? { documentsFolderPath: p.documentsFolderPath } : {}),
        ...(p.password !== undefined ? { password: p.password } : {}),
        ...(p.rememberOnStation ? { rememberOnStation: true } : {}),
        ...(p.withoutMissingDocuments ? { withoutMissingDocuments: true } : {}),
        ...(p.updateWithoutFiles ? { updateWithoutFiles: p.updateWithoutFiles } : {}),
        ...(p.rebuildManifest ? { rebuildManifest: true } : {}),
        ...(p.protectWithPassword !== undefined ? { protectWithPassword: p.protectWithPassword } : {}),
      }),
    'workspace.keyStatus': () => ctx.app.keyStatus(),
    'workspace.setPassword': (p) => ctx.app.setWorkspacePassword(p.current, p.password, p.renewKey === true),
    'workspace.stationProtection': () => ctx.app.stationProtection(),
    'workspace.rememberOnStation': (p) => ctx.app.setRememberOnStation(p.remember, p.password),
    'workspace.recoveryStatus': () => ctx.app.recovery.status(),
    'workspace.recoveryPrepare': (p) => ctx.app.recovery.prepare(p.password),
    'workspace.recoveryConfirm': (p) => ctx.app.recovery.confirm(p.mark),
    'workspace.recoveryRemove': (p) => ctx.app.recovery.remove(p.password),
    'workspace.openWithRecovery': (p) =>
      ctx.app.openWorkspaceWithRecovery(p.directory, p.passphrase, {
        ...(p.takeOverLock ? { takeOverLock: p.takeOverLock } : {}),
        ...(p.documentsFolderPath ? { documentsFolderPath: p.documentsFolderPath } : {}),
        ...(p.withoutMissingDocuments ? { withoutMissingDocuments: true } : {}),
        ...(p.updateWithoutFiles ? { updateWithoutFiles: p.updateWithoutFiles } : {}),
        ...(p.rebuildManifest ? { rebuildManifest: true } : {}),
      }),
    'workspace.recoverySetPassword': (p) => ctx.app.setPasswordAfterRecovery(p.password),
    'workspace.lockSettings': () => ctx.app.lockSettings(),
    'workspace.setLockAfter': (p) => ctx.app.setLockAfter(p.minutes),
    'workspace.close': async () => {
      await ctx.app.settleModules();
      const db = ctx.app.currentSession?.db;
      const closed = ctx.app.closeWorkspace();
      // La relecture des fichiers s'arrête au bloc en cours : sous Windows, un fichier encore ouvert empêche de renommer ou de déplacer le
      // dossier de l'espace. Jamais plus d'une seconde : le disque de l'espace a pu se taire.
      if (db) await Promise.race([fileChecksFinished(db), new Promise((done) => setTimeout(done, 1_000).unref())]);
      return closed;
    },
    'workspace.cancelOpening': () => ctx.app.cancelOpening(),
    'workspace.forgetRecent': (p) => ctx.app.forgetRecent(p.directory),
    'workspace.rename': (p) => ctx.app.renameWorkspace(p.name),
    // D233-DISQUE-SANS-LETTRE : réglages du poste, jamais captés (D-234).
    'workspace.mounts': () => ctx.app.mounts(),
    'workspace.allowMount': async (p) => {
      await ctx.app.allowMount(p);
      return ctx.app.mounts();
    },
    'workspace.forgetMount': async (p) => {
      ctx.app.forgetMount(p);
      return ctx.app.mounts();
    },

    'methods.list': (p) => s().methods.list(p ?? {}),
    'methods.get': (p) => s().methods.get(p.key, p.version),
    'methods.validate': (p) => ({ issues: s().methods.validate(p.definition) }),
    'methods.createDraft': (p) => s().methods.createDraft(p),
    'methods.updateDraft': (p) => {
      // stu-T5a : l'empreinte de lecture est un contrôle du poste qui écrit ; retirée des paramètres avant toute écriture,
      // elle n'est jamais captée ni répliquée (un poste plus ancien, au schéma strict, refuserait l'opération ; relecture F1).
      const { baseChecksum } = p;
      delete p.baseChecksum;
      return s().methods.updateDraft(p.key, p.version, p.definition, baseChecksum);
    },
    'methods.deleteDraft': (p) => s().methods.deleteDraft(p.key, p.version),
    'methods.archiveDraft': (p) => s().methods.archiveDraft(p.key, p.version, p.checksum, p.reason, p.methodUid),
    'methods.restoreDraft': (p) => s().methods.restoreDraft(p.id, p.version),
    'methods.archivedDrafts': (p) => s().methods.archivedDrafts(p?.key),
    'methods.publish': (p) => onShares(s(), () => s().methods.publish(p.key, p.version, p.releaseNote, p.checksum)),
    'methods.deprecate': (p) => s().methods.deprecate(p.key, p.version, p.reason),
    'methods.reinstate': (p) => s().methods.reinstate(p.key, p.version),
    'methods.importDefinition': (p) => s().methods.importDefinition(p.definition),

    'projects.list': (p) => projectsList(p),
    'projects.get': (p) => projectDetail(p.id),
    'projects.columnValues': (p) => onShares(s(), () => s().projects.columnValues(p.projectId, p.keys)),
    'projects.create': (p) => s().projects.create(p),
    'projects.update': (p) => s().projects.update(p),
    // `toKey` (stu-C2, stu-T4) : changement de méthode vers une copie descendante de la méthode du projet.
    'projects.migrationPlan': (p) => s().projectMigrations.plan(p.id, p.toVersion, {}, p.toKey, p.resolutions, p.back),
    'projects.migrate': (p) => s().projectMigrations.migrate(p),
    'projects.spaces': (p) => s().projectSpaces.overview(p.id),
    'projects.spacePlan': (p) => s().projectSpaces.plan(p.id, p.spaces, p.scope),
    'projects.addSpaces': (p) => onShares(s(), () => s().projectSpaces.add(p)),
    'projects.fieldPlan': (p) => s().projectSpaces.fieldPlan(p.id, p.field, p.scope),
    'projects.addField': (p) => onShares(s(), () => s().projectSpaces.addField(p)),
    'projects.migrations': (p) => s().projectMigrations.list(p.id),
    'projects.resolutions': (p) => s().projectMigrations.resolutions(p.id),
    'projects.resolveLeftBehind': (p) => s().projectMigrations.resolveLeftBehind(p),
    'projects.revertMigration': (p) => s().projectMigrations.revert(p),
    'projects.closureOverview': (p) => s().phases.closureOverview(p.id),
    'projects.close': (p) => s().phases.close(p),
    'projects.reopen': (p) => s().phases.reopen(p),
    'projects.archive': (p) => s().phases.archive(p),
    'projects.unarchive': (p) => s().phases.unarchive(p),
    'projects.delete': (p) => s().projects.trash(p),
    'projects.restore': (p) => s().projects.untrash(p),
    'baselines.list': (p) => s().baselines.list(p.projectId),
    'baselines.capture': (p) => s().baselines.capture(p),
    'baselines.compare': (p) => s().baselines.compare(p.projectId, p.baselineId, p.typeKeys),
    'phases.overview': (p) => s().phases.overview(p.projectId),
    'phases.decide': (p) => s().phases.decide(p),
    'phases.plan': (p) => s().phases.plan(p),
    'phases.createExpected': (p) => s().expectedItems.catchUp(p.projectId),
    'phases.assignRole': (p) => s().phases.assignRole(p),

    'items.list': (p) => s().items.listReadable(p),
    'items.unreadable': (p) => s().items.unreadable({ projectId: p.projectId }),
    'items.get': (p) => s().items.get(p.id),
    'items.create': (p) => s().items.create(p),
    'items.update': (p) => s().items.update(p),
    'items.availableTransitions': (p) => s().items.availableTransitions(p.id),
    'items.listTransitions': (p) => s().items.listTransitions(p.ids),
    'items.transition': (p) => s().items.transition(p),
    'items.undoTransition': (p) => s().items.undoTransition(p),
    'items.reorder': (p) => s().items.reorder(p),
    'items.setParent': (p) => s().items.setParent(p),
    'items.setProgress': (p) => s().items.setProgress(p),
    'items.setScheduling': (p) => s().items.setScheduling(p),
    'items.setPlanPlace': (p) => s().items.setPlanPlace(p),
    'items.delete': (p) => s().items.delete(p),
    'items.restore': (p) => s().items.restore(p),

    'links.list': (p) => s().links.list(p),
    'links.create': (p) => s().links.create(p),
    'links.update': (p) => s().links.update(p),
    'links.delete': (p) => s().links.delete(p.id),

    'proposals.list': (p) => s().proposals.listAll(p),
    'proposals.create': (p) => s().proposals.create(p),
    'proposals.accept': (p) => s().proposals.accept(p),
    'proposals.reject': (p) => s().proposals.reject(p),

    'history.list': (p) => s().history.list(p ?? {}),
  };
}
