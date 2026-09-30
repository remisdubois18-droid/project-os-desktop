/** Gestionnaires de l'API du noyau : traduction directe vers les services. */
import type { CoreApi } from '../../../core/contracts/api';
import type { Handlers, ModuleContext } from '../types';

export function createCoreHandlers(ctx: ModuleContext): Handlers<keyof CoreApi & string> {
  const s = () => ctx.requireSession();
  return {
    'app.info': () => ctx.app.info(),
    'app.startup': () => ctx.app.startupStatus(),
    'profile.get': () => ctx.app.profile(),
    'profile.update': (p) => ctx.app.updateProfile(p.name),

    'workspace.current': () => ctx.app.currentInfo(),
    'workspace.recent': () => ctx.app.recent(),
    'workspace.suggestDirectory': (p) => ctx.app.suggestDirectory(p.name),
    'workspace.create': (p) => ctx.app.createWorkspace(p.directory, p.name),
    'workspace.open': (p) => ctx.app.openWorkspace(p.directory, p.takeOverLock ? { takeOverLock: p.takeOverLock } : {}),
    'workspace.close': () => ctx.app.closeWorkspace(),
    'workspace.cancelOpening': () => ctx.app.cancelOpening(),
    'workspace.forgetRecent': (p) => ctx.app.forgetRecent(p.directory),
    'workspace.rename': (p) => ctx.app.renameWorkspace(p.name),

    'methods.list': (p) => s().methods.list(p ?? {}),
    'methods.get': (p) => s().methods.get(p.key, p.version),
    'methods.validate': (p) => ({ issues: s().methods.validate(p.definition) }),
    'methods.createDraft': (p) => s().methods.createDraft(p),
    'methods.updateDraft': (p) => s().methods.updateDraft(p.key, p.version, p.definition),
    'methods.deleteDraft': (p) => s().methods.deleteDraft(p.key, p.version),
    'methods.publish': (p) => s().methods.publish(p.key, p.version),
    'methods.deprecate': (p) => s().methods.deprecate(p.key, p.version, p.reason),
    'methods.reinstate': (p) => s().methods.reinstate(p.key, p.version),
    'methods.importDefinition': (p) => s().methods.importDefinition(p.definition),

    'projects.list': (p) => s().projects.list(p ?? {}),
    'projects.get': (p) => s().projects.detail(p.id),
    'projects.columnValues': (p) => s().projects.columnValues(p.projectId, p.keys),
    'projects.create': (p) => s().projects.create(p),
    'projects.update': (p) => s().projects.update(p),
    'projects.migrationPlan': (p) => s().projectMigrations.plan(p.id, p.toVersion),
    'projects.migrate': (p) => s().projectMigrations.migrate(p),
    'projects.migrations': (p) => s().projectMigrations.list(p.id),
    'projects.revertMigration': (p) => s().projectMigrations.revert(p),
    'projects.closureOverview': (p) => s().phases.closureOverview(p.id),
    'projects.close': (p) => s().phases.close(p),
    'projects.reopen': (p) => s().phases.reopen(p),
    'projects.archive': (p) => s().phases.archive(p),
    'projects.unarchive': (p) => s().phases.unarchive(p),
    'baselines.list': (p) => s().baselines.list(p.projectId),
    'baselines.capture': (p) => s().baselines.capture(p),
    // Coût prévu (EC-55) : rendu seulement si le compte peut lire le budget du projet (revue MC10-R-6) ; décision lue
    // dans l'aperçu des permissions du compte (`access.myPermissions`), qui n'écrit aucune trace de refus (MC11-R-1) ;
    // sinon `budget: null`, `budgetCaptured` inchangé.
    'baselines.compare': async (p) => {
      const r = s().baselines.compare(p.projectId, p.baselineId);
      if (!r.budget) return r;
      const mine = await ctx.app.call('access.myPermissions', { projectId: p.projectId });
      if (!mine.account) return r; // espace individuel : aucun contrôle de droits
      const budget = mine.capabilities.find((c) => c.method === 'finance.budget');
      return budget && (budget.decision === 'always' || budget.decision === 'granted') ? r : { ...r, budget: null };
    },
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
    'items.delete': (p) => s().items.delete(p),
    'items.restore': (p) => s().items.restore(p),

    'links.list': (p) => s().links.list(p),
    'links.create': (p) => s().links.create(p),
    'links.delete': (p) => s().links.delete(p.id),

    'proposals.list': (p) => s().proposals.list(p),
    'proposals.create': (p) => s().proposals.create(p),
    'proposals.accept': (p) => s().proposals.accept(p),
    'proposals.reject': (p) => s().proposals.reject(p),

    'history.list': (p) => s().history.list(p ?? {}),
  };
}
