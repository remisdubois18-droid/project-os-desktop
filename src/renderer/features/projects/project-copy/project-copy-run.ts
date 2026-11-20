/**
 * Dupliquer un projet géré par une méthode (BAO-18, étape B ; UC-04, UC-05 ; UC-36, UC-42 en contrainte) : **une suite d'opérations existantes**,
 * pilotée ici, sans React, avec `call` injecté (un essai d'intégration la rejoue contre le vrai module, avec deux postes). **Aucune méthode de copie
 * n'existe côté serveur** : chaque opération est déjà captée et rejouée ; le projet neuf voyage comme tout projet. Modèle : `views/board-copy-run.ts` (T9).
 *
 * Avant toute écriture : droits lus **sans trace** (`access.status`, `access.myPermissions`, toujours permises ; jamais un appel « pour voir »), source
 * lue (lectures seulement : le projet source n'est jamais touché), refus de la source (`sourceRefusal`), plan vérifié en entier (`planProjectCopy`).
 *
 * Ordre d'écriture : (1) `projects.create` (nom, description, champs de la fiche, **sans code**, même méthode **et même version**) ; puis droits relus
 * sur le projet neuf ; (2) fin prévue des étapes (`phases.plan`) ; (3) étiquettes (`label.create`) ; (4) éléments, **parents d'abord** : `items.create`
 * (type, titre, champs, étape, document attendu, `parentId` **neuf**), étiquettes posées par leur nom (`label.attach`), listes à cocher décochées
 * (`checklist.addList`, `checklist.add`) ; (5) champs `reference` vers un élément copié plus bas (`items.get` puis `items.update`) ; (6) dépendances
 * internes (`links.create`, `depends_on`, type et décalage de GANTT-LIENS).
 *
 * **Non atomique, et dit** : un échec, un refus ou un arrêt laisse un projet partiel que la personne ouvre, complète ou supprime ; rien de plus n'est
 * créé après. Ne lève jamais : tout est dans le résultat.
 */
import type { BoardArchiveState } from '../../../../core/contracts/api/boards';
import type { Checklist, ChecklistCounts } from '../../../../core/contracts/api/checklists';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { Item, Link, PhaseOverview, Project, ProjectDetail } from '../../../../core/contracts/entities';
import type { FieldDef, ObjectTypeDef } from '../../../../core/contracts/method';
import type { CopyList } from '../../../../core/domain/card-copy';
import {
  isLentToHere, planProjectCopy, sourceRefusal, SOURCE_NO_CREATE, SOURCE_UNREAD, type DateChoice, type ProjectCopyInput, type ProjectCopyPlan, type PlanSkipped,
} from '../../../../core/domain/project-copy';

export type CopyCall = (method: string, params?: unknown) => Promise<unknown>;

export type ProjectCopyStage = 'project' | 'phases' | 'labels' | 'items' | 'refs' | 'links';

export interface ProjectCopyFailure {
  stage: ProjectCopyStage;
  message: string;
  code: string | null;
}

export interface ProjectCopyProgress {
  stage: ProjectCopyStage;
  itemsDone: number;
  itemsTotal: number;
}

export interface ProjectCopyResult {
  /** Le projet neuf ; `null` si sa création a été refusée (rien n'est écrit). */
  project: Project | null;
  stopped: boolean;
  failure: ProjectCopyFailure | null;
  phasesDone: number;
  phasesTotal: number;
  labelsDone: number;
  labelsTotal: number;
  itemsDone: number;
  itemsTotal: number;
  refsDone: number;
  refsTotal: number;
  linksDone: number;
  linksTotal: number;
  /** Ce qui n'est pas copié par choix ou par règle (dit avant le clic et au bilan). */
  skipped: PlanSkipped;
  complete: boolean;
}

export interface ProjectCopyTarget {
  name: string;
  methodKey: string;
  methodVersion: string;
  /** Types de la méthode : leurs champs `reference` reçoivent l'identifiant neuf. */
  types: readonly ObjectTypeDef[];
}

export interface ProjectCopyOptions {
  /** Relu avant chaque opération : vrai = arrêter proprement. */
  shouldStop?: () => boolean;
  onProgress?: (p: ProjectCopyProgress) => void;
  /** Lu après la création du projet : méthodes que les droits (lus sans trace) refusent sur le projet neuf. */
  afterCreate?: (project: Project) => Promise<ReadonlySet<string>>;
}

class Stop extends Error {}

const FORBIDDEN_TEXT = 'Votre compte n’a pas le droit de faire cette étape sur le projet neuf : la duplication s’est arrêtée.';

function failureOf(stage: ProjectCopyStage, e: unknown): ProjectCopyFailure {
  const err = e as { message?: unknown; code?: unknown };
  return { stage, message: typeof err?.message === 'string' ? err.message : 'Échec inattendu.', code: typeof err?.code === 'string' ? err.code : null };
}

/** Copie un plan vers un projet neuf. Ne lève jamais. */
export async function runProjectCopy(call: CopyCall, target: ProjectCopyTarget, plan: ProjectCopyPlan, options: ProjectCopyOptions = {}): Promise<ProjectCopyResult> {
  const result: ProjectCopyResult = {
    project: null,
    stopped: false,
    failure: null,
    phasesDone: 0,
    phasesTotal: plan.phases.length,
    labelsDone: 0,
    labelsTotal: plan.labels.length,
    itemsDone: 0,
    itemsTotal: plan.items.length,
    refsDone: 0,
    refsTotal: plan.items.filter((i) => Object.keys(i.laterRefs).length > 0).length,
    linksDone: 0,
    linksTotal: plan.links.length,
    skipped: plan.skipped,
    complete: false,
  };
  const stop = options.shouldStop ?? (() => false);
  let denied: ReadonlySet<string> = new Set();
  let stage: ProjectCopyStage = 'project';
  const progress = (): void => options.onProgress?.({ stage, itemsDone: result.itemsDone, itemsTotal: result.itemsTotal });
  const check = (method: string): void => {
    if (stop()) throw new Stop();
    if (denied.has(method)) throw Object.assign(new Error(FORBIDDEN_TEXT), { code: 'FORBIDDEN' });
  };
  try {
    check('projects.create');
    progress();
    const project = (await call('projects.create', {
      name: target.name,
      methodKey: target.methodKey,
      methodVersion: target.methodVersion,
      ...(plan.description !== '' ? { description: plan.description } : {}),
      ...(Object.keys(plan.projectFields).length > 0 ? { fields: plan.projectFields } : {}),
    })) as Project;
    result.project = project;
    if (options.afterCreate) denied = await options.afterCreate(project);
    const projectId = project.id;

    stage = 'phases';
    progress();
    for (const p of plan.phases) {
      check('phases.plan');
      await call('phases.plan', { projectId, phaseKey: p.phaseKey, plannedEnd: p.plannedEnd });
      result.phasesDone += 1;
    }

    stage = 'labels';
    progress();
    const labelIds = new Map<string, string>();
    for (const l of plan.labels) {
      check('label.create');
      const state = (await call('label.create', { projectId, name: l.name, color: l.color })) as LabelState;
      for (const made of state.labels) labelIds.set(made.name, made.id);
      result.labelsDone += 1;
    }

    stage = 'items';
    progress();
    const newId = new Map<string, string>();
    const mapped = (sourceId: string): string => {
      const id = newId.get(sourceId);
      if (id === undefined) throw new Error('Un élément copié est introuvable dans le projet neuf.');
      return id;
    };
    for (const item of plan.items) {
      check('items.create');
      const fields = { ...item.fields };
      // Références vers un élément déjà créé : identifiant neuf (le plan ne les met ici que dans ce cas).
      const type = target.types.find((t) => t.key === item.typeKey);
      for (const def of type?.fields ?? []) if (def.type === 'reference' && typeof fields[def.key] === 'string') fields[def.key] = mapped(fields[def.key] as string);
      const made = (await call('items.create', {
        projectId,
        typeKey: item.typeKey,
        title: item.title,
        ...(Object.keys(fields).length > 0 ? { fields } : {}),
        phase: item.phase,
        ...(item.methodElement !== undefined ? { methodElement: item.methodElement } : {}),
        ...(item.parentSourceId !== null ? { parentId: mapped(item.parentSourceId) } : {}),
      })) as Item;
      newId.set(item.sourceId, made.id);
      for (const name of item.labelNames) {
        check('label.attach');
        const labelId = labelIds.get(name);
        if (labelId === undefined) throw new Error('Une étiquette du projet neuf est introuvable.');
        await call('label.attach', { itemId: made.id, labelId });
      }
      for (const list of item.lists) {
        if (denied.has('checklist.addList')) {
          for (const text of list.entries) {
            check('checklist.add');
            await call('checklist.add', { itemId: made.id, text });
          }
          continue;
        }
        check('checklist.addList');
        const after = (await call('checklist.addList', { itemId: made.id, title: list.title })) as Checklist;
        const listId = after.lists[after.lists.length - 1]!.id;
        for (const text of list.entries) {
          check('checklist.add');
          await call('checklist.add', { itemId: made.id, text, listId });
        }
      }
      result.itemsDone += 1;
      progress();
    }

    stage = 'refs';
    progress();
    for (const item of plan.items) {
      const keys = Object.keys(item.laterRefs);
      if (keys.length === 0) continue;
      check('items.get');
      const id = mapped(item.sourceId);
      const now = (await call('items.get', { id })) as Item;
      check('items.update');
      await call('items.update', { id, rev: now.rev, fields: Object.fromEntries(keys.map((k) => [k, mapped(item.laterRefs[k]!)])) });
      result.refsDone += 1;
    }

    stage = 'links';
    progress();
    for (const l of plan.links) {
      check('links.create');
      await call('links.create', {
        projectId,
        fromId: mapped(l.fromSourceId),
        toId: mapped(l.toSourceId),
        kind: 'depends_on',
        ...(l.dependencyType !== undefined ? { dependencyType: l.dependencyType } : {}),
        ...(l.lagDays !== undefined ? { lagDays: l.lagDays } : {}),
      });
      result.linksDone += 1;
    }
    result.complete = true;
  } catch (e) {
    if (e instanceof Stop) result.stopped = true;
    else result.failure = failureOf(stage, e);
  }
  return result;
}

/* ------------------------------------------------------------------------------------------------- Droits lus sans trace */

/** Lectures de la source : le compte doit lire **tout** le projet (sinon la duplication n'est pas faite, rien n'est appelé d'autre). */
export const SOURCE_READS = ['projects.get', 'items.list', 'items.get', 'phases.overview', 'links.list', 'label.get', 'checklist.counts', 'checklist.list', 'board.getArchive'] as const;
/** Méthodes appelées sur le projet neuf : leurs droits sont lus sur lui, juste après sa création. */
export const NEW_PROJECT_METHODS = ['phases.plan', 'label.create', 'items.create', 'label.attach', 'checklist.addList', 'checklist.add', 'items.get', 'items.update', 'links.create'] as const;

interface StatusRead {
  team: boolean;
  /** Compte du statut : `undefined` hors équipe, `null` sans compte choisi. */
  account: string | null | undefined;
}

async function statusOf(call: CopyCall): Promise<StatusRead> {
  const s = (await call('access.status')) as { team?: unknown; currentAccount?: { id?: unknown } | null };
  const team = s.team === true;
  return { team, account: team ? (typeof s.currentAccount?.id === 'string' ? s.currentAccount.id : null) : undefined };
}

/** Méthodes accordées (`always`, `granted`) par l'aperçu du compte attendu ; l'aperçu d'un autre compte n'accorde rien (D-235). */
async function grantedFor(call: CopyCall, account: string | null | undefined, projectId: string | null): Promise<Set<string>> {
  const mine = (await call('access.myPermissions', projectId ? { projectId } : {})) as { account?: { id: string } | null; capabilities: { method: string; decision: string }[] };
  if ((mine.account?.id ?? null) !== account) return new Set();
  return new Set(mine.capabilities.filter((c) => c.decision === 'always' || c.decision === 'granted').map((c) => c.method));
}

export interface CopyRights {
  team: boolean;
  account: string | null | undefined;
  /** Créer un projet (`projects.create`, droit de l'espace). */
  create: boolean;
  /** Le compte lit tout le projet source (`SOURCE_READS`, droits du projet). */
  readsAll: boolean;
  /** Le projet est prêté à ce poste (hors équipe seulement : un espace d'équipe n'a pas de prêt). */
  lentHere: boolean;
}

/** Droits de la duplication, lus sans trace. Hors équipe : tout est permis ; les relais du poste sont lus (`projectfile.relays`, permise). */
export async function readCopyRights(call: CopyCall, sourceId: string): Promise<CopyRights> {
  const status = await statusOf(call);
  if (!status.team) {
    const relays = (await call('projectfile.relays', {})) as { projectId: string; role: string; kind: string; state: string }[];
    return { team: false, account: undefined, create: true, readsAll: true, lentHere: isLentToHere(relays, sourceId) };
  }
  const space = await grantedFor(call, status.account, null);
  const project = await grantedFor(call, status.account, sourceId);
  return { team: true, account: status.account, create: space.has('projects.create'), readsAll: SOURCE_READS.every((m) => project.has(m)), lentHere: false };
}

/** Méthodes refusées sur le projet neuf (lues sans trace). Hors équipe : aucune. */
export async function deniedOnNewProject(call: CopyCall, rights: Pick<CopyRights, 'team' | 'account'>, projectId: string): Promise<ReadonlySet<string>> {
  if (!rights.team) return new Set();
  const granted = await grantedFor(call, rights.account, projectId);
  return new Set(NEW_PROJECT_METHODS.filter((m) => !granted.has(m)));
}

/* --------------------------------------------------------------------------------------------------------- Lire la source */

export interface SourceRead {
  detail: ProjectDetail;
  input: Omit<ProjectCopyInput, 'typeKeys' | 'dates'>;
}

/** Lit ce qu'il faut du projet source (lectures seulement). L'appelant a établi que le compte lit tout le projet (`readCopyRights`). */
export async function readProjectSource(call: CopyCall, sourceId: string): Promise<SourceRead> {
  const detail = (await call('projects.get', { id: sourceId })) as ProjectDetail;
  const def = detail.method.definition;
  const items = (await call('items.list', { projectId: sourceId })) as Item[];
  const phases = def.phases.length > 0 ? ((await call('phases.overview', { projectId: sourceId })) as PhaseOverview).phases : [];
  const links = (await call('links.list', { projectId: sourceId })) as Link[];
  const labels = (await call('label.get', { projectId: sourceId })) as LabelState;
  // Cartes archivées (T4a, tout le projet, sans tableau annoncé) : écartées du plan comme en T9. Une copie partielle refuse cette lecture ; elle est
  // de toute façon refusée comme source (`sourceRefusal`) : on ne la lit pas.
  const archived = detail.project.copy === true ? [] : ((await call('board.getArchive', { projectId: sourceId })) as BoardArchiveState).cards;
  const listsOf = new Map<string, CopyList[]>();
  const live = items.filter((i) => i.deletedAt === null);
  if (live.length > 0) {
    const counts = (await call('checklist.counts', { projectId: sourceId })) as ChecklistCounts;
    for (const item of live) {
      if ((counts.counts[item.id]?.total ?? 0) === 0) continue;
      const type = def.objectTypes.find((t) => t.key === item.typeKey);
      if (!type?.traits.includes('action')) continue;
      const list = (await call('checklist.list', { itemId: item.id })) as Checklist;
      listsOf.set(item.id, [...list.lists].sort((a, b) => a.position - b.position).map((l) => ({ title: l.title, entries: [...l.entries].sort((a, b) => a.position - b.position).map((e) => e.text) })));
    }
  }
  return {
    detail,
    input: {
      description: detail.project.description,
      projectFields: def.projectFields as FieldDef[],
      projectValues: detail.project.fields,
      types: def.objectTypes as ObjectTypeDef[],
      phases: phases.map((p) => ({ key: p.key, plannedEnd: p.plannedEnd })),
      items: items.map((i) => ({
        id: i.id,
        typeKey: i.typeKey,
        title: i.title,
        fields: i.fields,
        phase: i.phase,
        rank: i.rank,
        ref: i.ref,
        deletedAt: i.deletedAt,
        ...(i.methodElement !== undefined ? { methodElement: i.methodElement } : {}),
        ...(i.parentId !== undefined ? { parentId: i.parentId } : {}),
      })),
      labels: labels.labels,
      assignments: labels.assignments,
      archivedItemIds: new Set(archived.map((c) => c.itemId)),
      listsOf,
      links: links.filter((l) => l.projectId === sourceId),
    },
  };
}

/* ------------------------------------------------------------------------------------------------------- La suite entière */

export interface PerformArgs {
  sourceId: string;
  name: string;
  typeKeys: readonly string[];
  dates: DateChoice;
  shouldStop?: () => boolean;
  onProgress?: (p: ProjectCopyProgress) => void;
}

/** Ce que la suite rend : un résultat, ou le refus (rien n'est écrit) d'une étape de préparation. */
export type PerformOutcome = { refusal: string; result: null } | { refusal: null; result: ProjectCopyResult };

/** Droits, source, refus, plan, puis suite d'appels. Ne lève jamais. Ce que fait l'écran, et ce que rejouent les essais. */
export async function performProjectCopy(call: CopyCall, args: PerformArgs): Promise<PerformOutcome> {
  try {
    const rights = await readCopyRights(call, args.sourceId);
    if (!rights.create) return { refusal: SOURCE_NO_CREATE, result: null };
    if (!rights.readsAll) return { refusal: SOURCE_UNREAD, result: null };
    const source = await readProjectSource(call, args.sourceId);
    const { project, method } = source.detail;
    const refusal = sourceRefusal({
      copy: project.copy,
      handedBack: project.handedBack,
      deletedAt: project.deletedAt,
      methodKey: project.methodKey,
      methodStatus: method.status,
      methodVersion: project.methodVersion,
      phases: method.definition.phases.length,
      types: method.definition.objectTypes,
      lentHere: rights.lentHere,
    });
    if (refusal) return { refusal, result: null };
    const planned = planProjectCopy({ ...source.input, typeKeys: args.typeKeys, dates: args.dates });
    if (!planned.ok) return { refusal: planned.message, result: null };
    const result = await runProjectCopy(
      call,
      { name: args.name, methodKey: project.methodKey, methodVersion: project.methodVersion, types: method.definition.objectTypes },
      planned.plan,
      {
        ...(args.shouldStop ? { shouldStop: args.shouldStop } : {}),
        ...(args.onProgress ? { onProgress: args.onProgress } : {}),
        afterCreate: (made) => deniedOnNewProject(call, rights, made.id),
      },
    );
    return { refusal: null, result };
  } catch (e) {
    return { refusal: (e as { message?: string })?.message ?? 'La duplication n’a pas pu commencer.', result: null };
  }
}
