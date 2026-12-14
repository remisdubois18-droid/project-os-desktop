/** Gestionnaires de l'API du noyau : traduction directe vers les services. */
import type { ApiParsedParams, CoreApi } from '../../../core/contracts/api';
import type { ProjectDetail, ProjectSummary } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { Handlers, ModuleContext } from '../types';
import { attachmentCheckedHere, decidedForCaller, designatedObject, PRODUCED_BY_LINK_KIND } from './proposals';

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

  /** `projects.list` : projets de l'espace, avec le signal « copie rendue ». */
  const projectsList = (p: ApiParsedParams<'projects.list'>): ProjectSummary[] => withHandedBack(s(), s().projects.list(p ?? {}));

  /** `projects.get` : le détail, avec le signal « copie rendue ». */
  const projectDetail = (id: string): ProjectDetail => {
    const session = s();
    const detail = session.projects.detail(id);
    const back = session.handedBack(id);
    return back ? { ...detail, project: { ...detail.project, handedBack: { to: back.to, at: back.at } } } : detail;
  };

  /**
   * Règle 2 de la tranche `uc08-E2` : retirer un lien `produced_by` vers une réunion retire aux invités de la réunion la
   * lecture de l'objet produit ; il faut **aussi** pouvoir proposer depuis cette réunion. S'ajoute à la décision
   * ordinaire de `links.delete` (dispatcher, cible résolue au lien, sans type : jamais accordée à une permission limitée
   * à des types), faite d'abord et inchangée ; n'ouvre `links.delete` à personne. Lien introuvable ou d'un autre genre :
   * rien de plus (le service répond comme avant). `to_id` dont le type porte le trait `meeting` : décision à blanc de
   * « Créer une proposition depuis une réunion » sur elle ; `to_id` absent des éléments : même décision sur la cible non
   * résolue ; autre élément : aucune décision de plus (critère et limite : `proposals.ts`). Décision portée par la même
   * opération que la règle 3 (`decidedForCaller` : opération de service en cours, sinon opération « meeting » du compte
   * de l'appel) ; toujours accordée en mode individuel. Jamais au rejeu d'une opération reçue.
   */
  const assertProducedByRemovable = (linkId: string): void => {
    const session = s();
    if (!attachmentCheckedHere(session)) return;
    const link = session.db.get<{ kind: string; to_id: string }>('SELECT kind, to_id FROM links WHERE id = ?', linkId);
    if (!link || link.kind !== PRODUCED_BY_LINK_KIND) return;
    const to = designatedObject(session, link.to_id);
    if (to.found && !to.meeting) return;
    if (decidedForCaller(session, 'delete', 'meetings.createProposal', to.target, 'Retrait d’un lien vers une réunion')) return;
    throw new PosError(
      'FORBIDDEN',
      'Retrait refusé : ce lien rattache un élément à la réunion qui l’a produit ; le retirer demande aussi « Créer une proposition depuis une réunion » sur cette réunion.',
      { capability: 'meetings.createProposal', reason: 'produced_by_link' },
    );
  };

  return {
    'app.info': () => ctx.app.info(),
    'app.startup': () => ctx.app.startupStatus(),
    'profile.get': () => ctx.app.profile(),
    'profile.update': (p) => ctx.app.updateProfile(p.name, p.acknowledged),
    'profile.nameStatus': () => ctx.app.nameStatus(),
    'profile.confirmName': () => ctx.app.confirmName(),

    'workspace.current': () => ctx.app.currentInfo(),
    'workspace.recent': () => ctx.app.recent(),
    'workspace.suggestDirectory': (p) => ctx.app.suggestDirectory(p.name),
    'workspace.create': (p) => ctx.app.createWorkspace(p.directory, p.name),
    'workspace.open': (p) =>
      ctx.app.openWorkspace(p.directory, {
        ...(p.takeOverLock ? { takeOverLock: p.takeOverLock } : {}),
        ...(p.documentsFolderPath ? { documentsFolderPath: p.documentsFolderPath } : {}),
      }),
    'workspace.close': () => ctx.app.closeWorkspace(),
    'workspace.cancelOpening': () => ctx.app.cancelOpening(),
    'workspace.forgetRecent': (p) => ctx.app.forgetRecent(p.directory),
    'workspace.rename': (p) => ctx.app.renameWorkspace(p.name),
    // D233-DISQUE-SANS-LETTRE : réglages du poste, jamais captés. Tout compte actif du poste peut voir, autoriser et retirer (D-234).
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
    'methods.publish': (p) => s().methods.publish(p.key, p.version, p.releaseNote, p.checksum),
    'methods.deprecate': (p) => s().methods.deprecate(p.key, p.version, p.reason),
    'methods.reinstate': (p) => s().methods.reinstate(p.key, p.version),
    'methods.importDefinition': (p) => s().methods.importDefinition(p.definition),

    'projects.list': (p) => projectsList(p),
    'projects.get': (p) => projectDetail(p.id),
    'projects.columnValues': (p) => s().projects.columnValues(p.projectId, p.keys),
    'projects.create': (p) => s().projects.create(p),
    'projects.update': (p) => s().projects.update(p),
    // `toKey` (stu-C2, stu-T4) : changement de méthode vers une copie descendante de la méthode du projet.
    'projects.migrationPlan': (p) => s().projectMigrations.plan(p.id, p.toVersion, {}, p.toKey, p.resolutions),
    'projects.migrate': (p) => s().projectMigrations.migrate(p),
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
    'baselines.apply': (p) => s().baselines.apply(p),
    'baselines.compare': (p) => s().baselines.compare(p.projectId, p.baselineId),
    'phases.overview': (p) => s().phases.overview(p.projectId),
    'phases.decide': (p) => s().phases.decide(p),
    'phases.plan': (p) => s().phases.plan(p),
    'phases.assignRole': (p) => s().phases.assignRole(p),

    'items.list': (p) => s().items.list(p),
    'items.get': (p) => s().items.get(p.id),
    'items.create': (p) => s().items.create(p),
    'items.update': (p) => s().items.update(p),
    'items.availableTransitions': (p) => s().items.availableTransitions(p.id),
    'items.transition': (p) => s().items.transition(p),
    'items.reorder': (p) => s().items.reorder(p),
    'items.setParent': (p) => s().items.setParent(p),
    'items.delete': (p) => s().items.delete(p),
    'items.restore': (p) => s().items.restore(p),

    'links.list': (p) => s().links.list(p),
    'links.create': (p) => s().links.create(p, { targetRead: true }),
    // GANTT-LIENS (relance 1) : même garde que le retrait d'un lien `produced_by` vers une réunion, avant le service.
    'links.update': (p) => {
      assertProducedByRemovable(p.id);
      return s().links.update(p);
    },
    'links.delete': (p) => {
      assertProducedByRemovable(p.id);
      return s().links.delete(p.id);
    },

    'proposals.list': (p) => s().proposals.list(p),
    'proposals.create': (p) => s().proposals.create(p),
    'proposals.accept': (p) => s().proposals.accept(p),
    'proposals.reject': (p) => s().proposals.reject(p),

    'history.list': (p) => s().history.list(p ?? {}),
  };
}
