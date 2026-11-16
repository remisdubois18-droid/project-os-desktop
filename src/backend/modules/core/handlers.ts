/** Gestionnaires de l'API du noyau : traduction directe vers les services. */
import type { ApiParsedParams, CoreApi } from '../../../core/contracts/api';
import type { Item, ProjectDetail, ProjectSummary, TransitionOption } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { Handlers, ModuleContext } from '../types';
import { itemFromCopy } from './items';
import { projectDetailFromCopy, projectSummaryFromCopy } from './projects';
import { attachmentCheckedHere, decidedForCaller, designatedObject, PRODUCED_BY_LINK_KIND } from './proposals';

/**
 * Copies partielles lues par le noyau (lot L5-3, REP-20261009-0930, C-7 option A) : quand la ligne réelle est
 * absente (`projects`/`items`), le port `stationCopies` du module `sync` est consulté — jamais l'inverse (le
 * réel prime, D4). Sans port déclaré : comportement antérieur (`NOT_FOUND`, liste inchangée). Les copies sont
 * en **lecture seule** : une écriture qui vise une ligne absente mais détenue en copie est refusée `FORBIDDEN`
 * (« copie reçue, en lecture seule ») ; une absence sans copie garde le `NOT_FOUND` antérieur.
 */
export function createCoreHandlers(ctx: ModuleContext): Handlers<keyof CoreApi & string> {
  const s = () => ctx.requireSession();
  /** Port des copies détenues par ce poste ; `null` sans module qui le fournit (pas de `sync` monté). */
  const copies = ctx.app.modules.find((m) => m.stationCopies)?.stationCopies ?? null;

  /** Identifiant porté par le `NOT_FOUND` du noyau (`details.id`) ; `undefined` pour toute autre erreur. */
  const missingId = (e: unknown): string | undefined => {
    if (!PosError.is(e) || e.code !== 'NOT_FOUND') return undefined;
    const id = (e.details as { id?: unknown } | undefined)?.id;
    return typeof id === 'string' ? id : undefined;
  };

  /** F3D (C5) : le signal « copie rendue », rempli par **une seule requête** pour tous les projets ; absent sinon. */
  const withHandedBack = <T extends { id: string }>(session: ReturnType<typeof s>, rows: T[]): T[] => {
    const back = session.handedBackProvider?.(session);
    if (!back || back.size === 0) return rows;
    return rows.map((r) => {
      const b = back.get(r.id);
      return b ? { ...r, handedBack: { to: b.to, at: b.at } } : r;
    });
  };

  /** `projects.list` : projets réels, puis les projets détenus en copie partielle (ordre : nom puis identifiant). */
  const projectsList = (p: ApiParsedParams<'projects.list'>): ProjectSummary[] => {
    const session = s();
    const rows = withHandedBack(session, session.projects.list(p ?? {}));
    // Aucune copie quand on ne demande que les projets supprimés (A5) : une copie n'est jamais « supprimée ».
    if (!copies || p?.deleted === 'only') return rows;
    // `present` couvre tous les projets réels, supprimés compris : une copie du même identifiant n'est jamais servie pour un projet supprimé.
    const present = new Set(session.db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id));
    const extras = copies
      .projectCopies(session)
      .filter((d) => !present.has(d.projectId))
      .map((d) => projectSummaryFromCopy(session, d, copies.itemCopies(session, d.projectId).length))
      .filter((r) => !p?.status || p.status.includes(r.status))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
    return [...rows, ...extras];
  };

  /** `projects.get` : le détail réel, ou la copie détenue quand le projet est absent de `projects`. */
  const projectDetail = (id: string): ProjectDetail => {
    const session = s();
    try {
      const detail = session.projects.detail(id);
      const back = session.handedBack(id);
      return back ? { ...detail, project: { ...detail.project, handedBack: { to: back.to, at: back.at } } } : detail;
    } catch (e) {
      if (missingId(e) === id) {
        const doc = copies?.projectCopy(session, id);
        if (doc) return projectDetailFromCopy(session, doc);
      }
      throw e;
    }
  };

  /** `items.get` : l'objet réel, ou sa copie détenue quand il est absent d'`items`. */
  const itemGet = (id: string): Item => {
    const session = s();
    try {
      return session.items.get(id);
    } catch (e) {
      if (missingId(e) === id) {
        const doc = copies?.itemCopy(session, id);
        if (doc) return itemFromCopy(doc);
      }
      throw e;
    }
  };

  /**
   * `items.list` : les objets réels du projet ; projet absent de `projects` → les seuls objets détenus en
   * copie de ce projet (filtres `typeKeys`/`ids` identiques) — `[]` si le projet est détenu en copie sans
   * objet, `NOT_FOUND` antérieur si rien n'est détenu du tout.
   */
  const itemsList = (p: ApiParsedParams<'items.list'>): Item[] => {
    const session = s();
    try {
      return session.items.list(p);
    } catch (e) {
      if (missingId(e) === p.projectId && copies) {
        const docs = copies.itemCopies(session, p.projectId);
        if (docs.length > 0 || copies.projectCopy(session, p.projectId)) {
          return docs
            .filter((d) => !p.typeKeys || p.typeKeys.includes(d.typeKey))
            .filter((d) => !p.ids || p.ids.includes(d.id))
            .map(itemFromCopy)
            .sort((a, b) => a.typeKey.localeCompare(b.typeKey) || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
        }
      }
      throw e;
    }
  };

  /**
   * `items.availableTransitions` : un objet en copie n'a pas de workflow calculable ici — liste vide plutôt
   * qu'un `NOT_FOUND` qui contredirait `items.get`.
   */
  const itemTransitions = (id: string): TransitionOption[] => {
    const session = s();
    try {
      return session.items.availableTransitions(id);
    } catch (e) {
      if (missingId(e) === id && copies?.itemCopy(session, id)) return [];
      throw e;
    }
  };

  /**
   * Écriture refusée quand la ligne visée est absente des tables réelles mais détenue en copie : `FORBIDDEN`
   * « lecture seule » au lieu du `NOT_FOUND` — la copie n'est jamais une cible d'écriture (REP point 3).
   */
  const write = <T>(fn: () => T): T => {
    try {
      return fn();
    } catch (e) {
      const id = missingId(e);
      if (id !== undefined && copies) {
        if (copies.itemCopy(s(), id)) throw new PosError('FORBIDDEN', 'Cet élément n’existe sur ce poste que comme copie reçue, en lecture seule.', { copy: id });
        if (copies.projectCopy(s(), id)) throw new PosError('FORBIDDEN', 'Ce projet n’existe sur ce poste que comme copie reçue, en lecture seule.', { copy: id });
      }
      throw e;
    }
  };

  /**
   * Règle 1 de la tranche `uc08-E2` (commentaire commun dans `proposals.ts`) : en **mode équipe**, le genre
   * `produced_by` est réservé au noyau — posé par l'acceptation d'une proposition (`ProposalService.decide`, qui appelle
   * le service des liens directement, inchangé) ; `links.create` appelé par l'API le refuse (`VALIDATION`), pour tout
   * compte, après la décision ordinaire du dispatcher. Mode individuel inchangé (« Inchangés : tout le mode
   * individuel », fiche v14 ; aucun invité n'y existe). Jamais au rejeu d'une opération reçue (le point fait foi : un
   * point ancien a pu l'accepter). Les autres genres sont inchangés.
   */
  const assertLinkKindCreatable = async (kind: string): Promise<void> => {
    if (kind !== PRODUCED_BY_LINK_KIND || !attachmentCheckedHere(s())) return;
    // Sans module `access`, il n'y a pas de mode équipe.
    if (!ctx.app.modules.some((m) => m.id === 'access') || !(await ctx.app.call('access.status')).team) return;
    throw new PosError('VALIDATION', 'Ce genre de lien est posé par l’acceptation d’une proposition de réunion ; il ne se crée pas à la main.', {
      path: 'kind',
      reason: 'reserved_link_kind',
    });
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

  /**
   * Le compte peut-il autoriser un disque monté sans lettre ? Même droit que « Régler le dossier des documents de ce poste » (écrire
   * dans l'espace) : décision lue dans l'aperçu des permissions (`access.myPermissions`, qui n'écrit aucune trace de refus). Espace
   * individuel ou sans module `access` : toujours. Sert à rendre le bouton inactif ; `workspace.allowMount` refuse de toute façon (`FORBIDDEN`).
   */
  const canAllowMount = async (): Promise<boolean> => {
    if (!ctx.app.modules.some((m) => m.id === 'access')) return true;
    const mine = await ctx.app.call('access.myPermissions');
    if (!mine.account) return true;
    const cap = mine.capabilities.find((c) => c.method === 'workspace.allowMount');
    return !!cap && (cap.decision === 'always' || cap.decision === 'granted');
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
    // D233-DISQUE-SANS-LETTRE : réglages du poste, jamais captés. `canAllow` : le compte peut-il autoriser (droit d'écrire dans l'espace) ?
    'workspace.mounts': async () => ctx.app.mounts(await canAllowMount()),
    'workspace.allowMount': async (p) => {
      await ctx.app.allowMount(p);
      return ctx.app.mounts(await canAllowMount());
    },
    'workspace.forgetMount': async (p) => {
      ctx.app.forgetMount(p);
      return ctx.app.mounts(await canAllowMount());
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
    'projects.update': (p) => write(() => s().projects.update(p)),
    // `toKey` (stu-C2, stu-T4) : changement de méthode vers une copie descendante de la méthode du projet.
    'projects.migrationPlan': (p) => s().projectMigrations.plan(p.id, p.toVersion, {}, p.toKey, p.resolutions),
    'projects.migrate': (p) => write(() => s().projectMigrations.migrate(p)),
    'projects.migrations': (p) => s().projectMigrations.list(p.id),
    'projects.resolutions': (p) => s().projectMigrations.resolutions(p.id),
    'projects.resolveLeftBehind': (p) => write(() => s().projectMigrations.resolveLeftBehind(p)),
    'projects.revertMigration': (p) => write(() => s().projectMigrations.revert(p)),
    'projects.closureOverview': (p) => s().phases.closureOverview(p.id),
    'projects.close': (p) => write(() => s().phases.close(p)),
    'projects.reopen': (p) => write(() => s().phases.reopen(p)),
    'projects.archive': (p) => write(() => s().phases.archive(p)),
    'projects.unarchive': (p) => write(() => s().phases.unarchive(p)),
    'projects.delete': (p) => write(() => s().projects.trash(p)),
    'projects.restore': (p) => write(() => s().projects.untrash(p)),
    'baselines.list': (p) => s().baselines.list(p.projectId),
    'baselines.capture': (p) => {
      // F5 de `COLLAB_CONFLITS` : l'instantané est porté à tous les postes tel que cet espace le voit ; un poste qui ne
      // détient le projet qu'en copie partielle l'enverrait incomplet. Refus avant toute écriture.
      if (copies && (copies.projectCopy(s(), p.projectId) || copies.itemCopies(s(), p.projectId).length > 0)) {
        throw new PosError('FORBIDDEN', 'Ce poste ne détient pas tout le projet : la référence de base doit être enregistrée depuis un poste qui l’a en entier.');
      }
      return write(() => s().baselines.capture(p));
    },
    'baselines.apply': (p) => write(() => s().baselines.apply(p)),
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
    'phases.decide': (p) => write(() => s().phases.decide(p)),
    'phases.plan': (p) => write(() => s().phases.plan(p)),
    'phases.assignRole': (p) => write(() => s().phases.assignRole(p)),

    'items.list': (p) => itemsList(p),
    'items.get': (p) => itemGet(p.id),
    'items.create': (p) => write(() => s().items.create(p)),
    'items.update': (p) => write(() => s().items.update(p)),
    'items.availableTransitions': (p) => itemTransitions(p.id),
    'items.transition': (p) => write(() => s().items.transition(p)),
    'items.reorder': (p) => write(() => s().items.reorder(p)),
    'items.delete': (p) => write(() => s().items.delete(p)),
    'items.restore': (p) => write(() => s().items.restore(p)),

    'links.list': (p) => s().links.list(p),
    'links.create': async (p) => {
      await assertLinkKindCreatable(p.kind);
      return write(() => s().links.create(p));
    },
    'links.delete': (p) =>
      write(() => {
        assertProducedByRemovable(p.id);
        return s().links.delete(p.id);
      }),

    'proposals.list': (p) => s().proposals.list(p),
    'proposals.create': (p) => write(() => s().proposals.create(p)),
    'proposals.accept': (p) => write(() => s().proposals.accept(p)),
    'proposals.reject': (p) => write(() => s().proposals.reject(p)),

    'history.list': (p) => s().history.list(p ?? {}),
  };
}
