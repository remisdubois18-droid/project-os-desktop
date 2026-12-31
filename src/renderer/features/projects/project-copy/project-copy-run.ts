/**
 * Dupliquer un projet géré par une méthode (BAO-18, étape B ; UC-04, UC-05 ; UC-36, UC-42 en contrainte) : **une suite d'opérations existantes**,
 * pilotée ici, sans React, avec `call` injecté (un essai d'intégration la rejoue contre le vrai module, avec deux postes). **Aucune méthode de copie
 * n'existe côté serveur** : chaque opération est déjà captée et rejouée ; le projet neuf voyage comme tout projet. Modèle : `views/board-copy-run.ts` (T9).
 *
 * Avant toute écriture : source lue (lectures seulement : le projet source n'est jamais touché), refus de la source (`sourceRefusal`), plan vérifié en entier (`planProjectCopy`).
 *
 * Ordre d'écriture : (1) `projects.create` (nom, description, champs de la fiche, **sans code**, même méthode **et même version**) ; (2) fin prévue des étapes (`phases.plan`) ; (3) étiquettes (`label.create`) ; (4) éléments, **parents d'abord** : `items.create`
 * (type, titre, champs, étape, document attendu, `parentId` **neuf**), contrainte et date limite (`items.setScheduling`, avant tout sous-élément : une tâche
 * parente refuse une contrainte), couverture d'une couleur (`board.setCover`), étiquettes posées par leur nom (`label.attach`), listes à cocher décochées
 * (`checklist.addList`, `checklist.add`, `checklist.setDetails`) ; (5) champs `reference` vers un élément copié plus bas (`items.get` puis `items.update`) ; (6) dépendances
 * internes (`links.create`, `depends_on`, type et décalage de GANTT-LIENS) ; (7) déroulés (`runsheet.create`, étapes comprises, D-861).
 *
 * **En entier ou pas du tout** (audit du 2026-12-11, DATA-01, D-314) : l'écran passe `atomic` (lot de l'écran) ; un échec, un refus, un arrêt ou
 * l'application fermée en cours de copie n'écrivent rien (`rolledBack`). Sans `atomic` (essais), un échec laisse un projet partiel, et le dit.
 * Un nom de personne trop proche d'une personne de la liste (projet repris d'un fichier) est laissé vide et compté (`project-copy-people.ts`).
 * Ne lève jamais : tout est dans le résultat.
 */
import { typesForCopy } from '../../../../core/domain/tool-fields';
import { projectSheetFields } from '../../../../core/vat';
import type { Atomic } from '../../../api/atomic';
import type { BoardArchiveState, BoardLookState } from '../../../../core/contracts/api/boards';
import type { Checklist, ChecklistCounts } from '../../../../core/contracts/api/checklists';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { Item, Link, PhaseOverview, Project, ProjectDetail } from '../../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../../core/contracts/method';
import { createsExpected } from '../../../../core/domain/auto-create';
import type { DetailedCopyList } from '../../../../core/domain/card-copy';
import { foldText } from '../../../../core/domain/text';
import { withoutToday } from '../../../../core/domain/fields';
import { sheetDate } from '../../../../core/domain/project-target';
import { happenedFields, happenedTypes } from '../../../../core/domain/happened-fields';
import { findWorkflow } from '../../../../core/domain/method-model';
import {
  isLentToHere, planProjectCopy, sourceRefusal, type DateChoice, type ProjectCopyInput, type ProjectCopyPlan, type PlanSkipped, type SourceRunsheet,
} from '../../../../core/domain/project-copy';
import { calendarsForProject } from '../../../../core/domain/workcal-lent';
import { calendarFor } from '../../../../core/domain/workcal-resolve';
import { isWorkday, MAX_DATE, MIN_DATE } from '../../../../core/domain/workdays';
import type { WorkcalProjectDays, WorkcalState } from '../../../../core/contracts/api/workcal';
import { planKey } from '../../../../core/domain/rank';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { writeScheduling } from '../views/card-copy-run';
import { createRunsheet, createWithPeople, writeCaseDetails, type PersonLeftOut } from './project-copy-people';
import type { Runsheet } from '../../../../core/runsheets/model';
import { isLinkField, mapLinked } from '../../../../core/domain/link-fields';
import { hasTeamRight } from '../../../../core/domain/project-writable';

export type CopyCall = (method: string, params?: unknown) => Promise<unknown>;

export type ProjectCopyStage = 'project' | 'phases' | 'labels' | 'items' | 'refs' | 'links' | 'runsheets' | 'meetings' | 'flows';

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
  /** Éléments créés avec une contrainte de date ou une date limite (D-555). */
  schedulingDone: number;
  /** Noms laissés vides : trop proches d'une personne de la liste (`project-copy-people.ts`). */
  peopleLeftOut: PersonLeftOut[];
  refsDone: number;
  refsTotal: number;
  linksDone: number;
  linksTotal: number;
  runsheetsDone: number;
  runsheetsTotal: number;
  /** Déroulés laissés : la personne n'a pas le droit d'en écrire dans le projet d'arrivée. */
  runsheetsRefused: number;
  /** Projet tiré d'un modèle (D-994, D-995) : réunions, une série comptant pour toutes les siennes, et automatismes créés. */
  meetingsDone?: number;
  flowsDone?: number;
  /** Les jours de travail propres au projet d'origine ne se lisent pas : le projet créé suit ceux de l'équipe (D-1367). */
  workdaysUnread?: true;
  /** Ce qui n'est pas copié par choix ou par règle (dit avant le clic et au bilan). */
  skipped: PlanSkipped;
  complete: boolean;
  /** Copie faite dans un lot (D-314) et annulée en entier (échec, refus ou arrêt) : rien n'est écrit, `project` est `null`. */
  rolledBack?: true;
}

export interface ProjectCopyTarget {
  name: string;
  methodKey: string;
  methodVersion: string;
  /** Types de la méthode : leurs champs `reference` reçoivent l'identifiant neuf. */
  types: readonly ObjectTypeDef[];
  /** Champs de la fiche du projet. */
  projectFields: readonly FieldDef[];
  /** Projet qui existe déjà (D-637) : rien n'est créé que les éléments, et ses étiquettes de même nom servent. */
  into?: { project: Project; labels: LabelState['labels'] } | undefined;
  /** Jours de travail propres au projet copié (D-1367) ; `null` : illisibles. */
  workdays?: WorkcalProjectDays | null | undefined;
  /** Reçoit l'identifiant neuf de chaque élément d'origine. */
  onMade?: ((sourceId: string, made: Item) => void) | undefined;
}

/** Écrit un déroulé du plan dans le projet neuf, rattaché à la copie de son élément (D-861). */
export const writePlannedRunsheet = (call: CopyCall, projectId: string, { itemSourceId, ...sheet }: ProjectCopyPlan['runsheets'][number], mapped: (sourceId: string) => string, leftOut: PersonLeftOut[]): Promise<Runsheet> =>
  createRunsheet(call, { ...sheet, projectId, itemId: itemSourceId === null ? null : mapped(itemSourceId) }, leftOut);

export interface ProjectCopyOptions {
  /** Relu avant chaque opération : vrai = arrêter proprement. */
  shouldStop?: () => boolean;
  onProgress?: (p: ProjectCopyProgress) => void;
}

class Stop extends Error {}

/** Deux étiquettes du même nom à la casse et aux accents près sont la même (règle de `label.create`). */
const labelKey = (name: string): string => foldText(name.trim());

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
    schedulingDone: 0,
    peopleLeftOut: [],
    refsDone: 0,
    refsTotal: plan.items.filter((i) => Object.keys(i.laterRefs).length > 0).length,
    linksDone: 0,
    linksTotal: plan.links.length,
    runsheetsDone: 0,
    runsheetsTotal: plan.runsheets.length,
    runsheetsRefused: 0,
    skipped: plan.skipped,
    ...(target.workdays === null ? { workdaysUnread: true as const } : {}),
    complete: false,
  };
  const stop = options.shouldStop ?? (() => false);
  let stage: ProjectCopyStage = 'project';
  const progress = (): void => options.onProgress?.({ stage, itemsDone: result.itemsDone, itemsTotal: result.itemsTotal });
  const check = (): void => {
    if (stop()) throw new Stop();
  };
  try {
    check();
    progress();
    const project = target.into?.project ?? (await createWithPeople(call, 'projects.create', {
      name: target.name,
      methodKey: target.methodKey,
      methodVersion: target.methodVersion,
      ...(plan.description !== '' ? { description: plan.description } : {}),
      ...(Object.keys(plan.projectFields).length > 0 ? { fields: plan.projectFields } : {}),
    }, target.projectFields, null, result.peopleLeftOut)) as Project;
    result.project = project;
    const projectId = project.id;
    if (target.workdays) await call('workcal.setProject', { projectId, ...target.workdays });

    stage = 'phases';
    progress();
    for (const p of plan.phases) {
      check();
      // Projet neuf : aucune date prévue encore, sinon celle que l'étape vient de reprendre de sa fiche (contrôle de version D-351).
      const reprise = target.into ? null : sheetDate(p.endField, project.fields ?? {});
      if (reprise !== p.plannedEnd) await call('phases.plan', { projectId, phaseKey: p.phaseKey, plannedEnd: p.plannedEnd, previousPlannedEnd: reprise });
      result.phasesDone += 1;
    }

    stage = 'labels';
    progress();
    const labelIds = new Map<string, string>((target.into?.labels ?? []).map((l) => [labelKey(l.name), l.id]));
    for (const l of plan.labels) {
      check();
      if (labelIds.has(labelKey(l.name))) {
        result.labelsDone += 1;
        continue;
      }
      const state = (await call('label.create', { projectId, name: l.name, color: l.color })) as LabelState;
      for (const made of state.labels) labelIds.set(labelKey(made.name), made.id);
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
      check();
      const fields = { ...item.fields };
      // Références vers un élément déjà créé : identifiant neuf (le plan ne les met ici que dans ce cas).
      const type = target.types.find((t) => t.key === item.typeKey);
      for (const def of type?.fields ?? []) if (isLinkField(def) && fields[def.key] !== undefined) fields[def.key] = mapLinked(fields[def.key]!, mapped);
      const sent = withoutToday(type?.fields ?? [], fields);
      const made = (await createWithPeople(call, 'items.create', {
        projectId,
        typeKey: item.typeKey,
        title: item.title,
        ...(Object.keys(sent).length > 0 ? { fields: sent } : {}),
        ...(item.phase !== undefined ? { phase: item.phase } : {}),
        ...(item.methodElement !== undefined ? { methodElement: item.methodElement } : {}),
        ...(item.parentSourceId !== null ? { parentId: mapped(item.parentSourceId) } : {}),
      }, type?.fields ?? [], item.title, result.peopleLeftOut)) as Item;
      newId.set(item.sourceId, made.id);
      target.onMade?.(item.sourceId, made);
      if (item.scheduling) {
        check();
        await writeScheduling(call, made.id, item.scheduling);
        result.schedulingDone += 1;
      }
      if (item.planRank !== undefined) {
        check();
        await call('items.setPlanPlace', { id: made.id, planRank: item.planRank });
      }
      if (item.coverColor !== undefined) {
        check();
        await call('board.setCover', { itemId: made.id, cover: { color: item.coverColor } });
      }
      for (const name of item.labelNames) {
        check();
        const labelId = labelIds.get(labelKey(name));
        if (labelId === undefined) throw new Error('Une étiquette du projet neuf est introuvable.');
        await call('label.attach', { itemId: made.id, labelId });
      }
      for (const list of item.lists) {
        check();
        const after = (await call('checklist.addList', { itemId: made.id, title: list.title })) as Checklist;
        const listId = after.lists[after.lists.length - 1]!.id;
        for (const [n, text] of list.entries.entries()) {
          check();
          const now = (await call('checklist.add', { itemId: made.id, text, listId })) as Checklist;
          const detail = list.details?.[n];
          if (!detail || (detail.assignee === null && detail.dueOn === null && !detail.done)) continue;
          const added = now.lists.find((l) => l.id === listId)!.entries.reduce((a, b) => (b.position > a.position ? b : a));
          if (detail.assignee !== null || detail.dueOn !== null) await writeCaseDetails(call, added.id, detail, item.title, result.peopleLeftOut);
          if (detail.done) await call('checklist.toggle', { id: added.id, done: true });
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
      check();
      const id = mapped(item.sourceId);
      const now = (await call('items.get', { id })) as Item;
      check();
      await call('items.update', { id, rev: now.rev, fields: Object.fromEntries(keys.map((k) => [k, mapLinked(item.laterRefs[k]!, mapped)])) });
      result.refsDone += 1;
    }

    stage = 'links';
    progress();
    for (const l of plan.links) {
      check();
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

    stage = 'runsheets';
    progress();
    // Vers un projet qui existe déjà, écrire un déroulé est un droit à part : les éléments partent quand même, et le bilan le dit. Jugé avant d'écrire :
    // dans un lot, le droit n'est vérifié qu'à la fin, et tout serait refusé.
    if (target.into && !hasTeamRight(target.into.project, 'pilotage')) result.runsheetsRefused = plan.runsheets.length;
    else
      for (const sheet of plan.runsheets) {
        check();
        await writePlannedRunsheet(call, projectId, sheet, mapped, result.peopleLeftOut);
        result.runsheetsDone += 1;
      }
    result.complete = true;
  } catch (e) {
    if (e instanceof Stop) result.stopped = true;
    else result.failure = failureOf(stage, e);
  }
  return result;
}

/* --------------------------------------------------------------------------------------------------------- Lire la source */

export interface SourceRead {
  detail: ProjectDetail;
  items: Item[];
  input: Omit<ProjectCopyInput, 'typeKeys' | 'dates'>;
}

/** Le projet n'est-il que prêté à ce poste ? Rien n'en est alors copié ailleurs. */
export async function readLentHere(call: CopyCall, projectId: string): Promise<boolean> {
  return isLentToHere((await call('projectfile.relays', {})) as Parameters<typeof isLentToHere>[0], projectId);
}

/** Un déroulé tel qu'il se copie : ce qui est prévu seulement. */
export const copiedRunsheet = (r: Runsheet): SourceRunsheet => ({
  title: r.title,
  notes: r.notes,
  startAt: r.startAt,
  itemId: r.itemId,
  launched: r.startedAt !== null || r.endedAt !== null,
  steps: r.steps.map(({ track, kind, title, details, assignee, offsetMin, durationMin }) => ({ track, kind, title, details, assignee, offsetMin, durationMin })),
});

/** Lit ce qu'il faut du projet source (lectures seulement). */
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
  // Couvertures (D-552) : lues par un tableau de la méthode, pour tout le projet ; une image suit sa pièce jointe, qui n'est pas copiée.
  const boardKey = def.views.find((v) => v.kind === 'kanban')?.key;
  const covers = detail.project.copy === true || boardKey === undefined ? [] : ((await call('board.getLook', { projectId: sourceId, viewKey: boardKey })) as BoardLookState).covers;
  const colorOf = new Map(covers.flatMap((c) => ('color' in c ? [[c.itemId, c.color] as const] : [])));
  // Déroulés (D-861), sans leurs heures réelles.
  const sheets = detail.project.copy === true ? [] : ((await call('runsheet.list', { projectId: sourceId })) as Runsheet[]);
  const listsOf = new Map<string, DetailedCopyList[]>();
  const ranged = items.some((i) => i.planRank !== undefined);
  const live = items.filter((i) => i.deletedAt === null);
  if (live.length > 0) {
    const counts = (await call('checklist.counts', { projectId: sourceId })) as ChecklistCounts;
    for (const item of live) {
      if ((counts.counts[item.id]?.total ?? 0) === 0) continue;
      const type = def.objectTypes.find((t) => t.key === item.typeKey);
      if (!type?.traits.includes('action')) continue;
      const list = (await call('checklist.list', { itemId: item.id })) as Checklist;
      listsOf.set(item.id, [...list.lists].sort((a, b) => a.position - b.position).map((l) => {
        const entries = [...l.entries].sort((a, b) => a.position - b.position);
        return { title: l.title, entries: entries.map((e) => e.text), details: entries.map((e) => ({ assignee: e.assignee, dueOn: e.dueOn, done: e.done })) };
      }));
    }
  }
  return {
    detail,
    items,
    input: {
      description: detail.project.description,
      projectFields: projectSheetFields(def),
      projectValues: detail.project.fields,
      types: typesForCopy(def),
      initialOf: (t) => findWorkflow(def, t.key)?.initial ?? null,
      factsOf: (typeKey) => happenedFields(def, typeKey),
      factTypes: happenedTypes(def),
      phases: phases.map((p) => ({ key: p.key, plannedEnd: p.plannedEnd, endField: def.phases.find((x) => x.key === p.key)?.endField })),
      items: items.map((i) => ({
        id: i.id,
        typeKey: i.typeKey,
        title: i.title,
        fields: i.fields,
        phase: i.phase,
        rank: i.rank,
        ref: i.ref,
        state: i.state,
        deletedAt: i.deletedAt,
        ...(i.methodElement !== undefined ? { methodElement: i.methodElement } : {}),
        ...(i.parentId !== undefined ? { parentId: i.parentId } : {}),
        scheduling: schedulingOf(i),
        // Les références de la copie sont neuves : dès qu'une ligne a été rangée, chacune emporte sa place (D-945).
        ...(ranged ? { planRank: planKey(i) } : {}),
        coverColor: colorOf.get(i.id),
      })),
      labels: labels.labels,
      assignments: labels.assignments,
      archivedItemIds: new Set(archived.map((c) => c.itemId)),
      listsOf,
      runsheets: sheets.map(copiedRunsheet),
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

/** Lot (D-314) : une copie qui n'est pas complète est annulée en entier ; le résultat dit ce qui s'est passé, sans projet. Sans `atomic` (essais) : telle quelle. */
export async function copyInOneGo(call: CopyCall, copy: (c: CopyCall) => Promise<ProjectCopyResult>, atomic?: Atomic<CopyCall>): Promise<ProjectCopyResult> {
  if (!atomic) return copy(call);
  let partial: ProjectCopyResult | null = null;
  try {
    return await atomic(async (inBatch) => {
      const r = await copy(inBatch);
      if (!r.complete) {
        partial = r;
        throw new Error(r.failure?.message ?? 'Duplication arrêtée.');
      }
      return r;
    });
  } catch (e) {
    const r = partial as ProjectCopyResult | null;
    if (!r) throw e;
    return { ...r, project: null, rolledBack: true, phasesDone: 0, labelsDone: 0, itemsDone: 0, schedulingDone: 0, peopleLeftOut: [], refsDone: 0, linksDone: 0, runsheetsDone: 0 };
  }
}

/** Fin d'une copie complète : ce que la méthode crée d'office et que la copie n'a pas apporté (D-767), dans le même lot. */
export async function withExpected(call: CopyCall, def: MethodDefinition, run: Promise<ProjectCopyResult>): Promise<ProjectCopyResult> {
  const r = await run;
  if (!r.complete || !r.project || !createsExpected(def)) return r;
  try {
    await call('phases.createExpected', { projectId: r.project.id });
    return r;
  } catch (e) {
    const err = e as { message?: string; code?: string };
    return { ...r, complete: false, failure: { stage: 'items', message: err.message ?? 'Les éléments prévus par la méthode n’ont pas pu être créés.', code: err.code ?? null } };
  }
}

/** Source, refus, plan, puis suite d'appels. Ne lève jamais. Ce que fait l'écran, et ce que rejouent les essais. */
export async function performProjectCopy(call: CopyCall, args: PerformArgs, atomic?: Atomic<CopyCall>): Promise<PerformOutcome> {
  try {
    const lentHere = await readLentHere(call, args.sourceId);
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
      lentHere,
    });
    if (refusal) return { refusal, result: null };
    const state = (await call('workcal.get')) as WorkcalState;
    // Jours de travail du projet, que la copie garde : seulement pour une nouvelle date de début (D-639).
    const team = args.dates.mode === 'start' ? calendarFor(null, calendarsForProject(state, args.sourceId)).calendar : null;
    const workdays = state.projects?.find((p) => p.projectId === args.sourceId)?.days;
    const planned = planProjectCopy({ ...source.input, typeKeys: args.typeKeys, dates: args.dates, workday: team ? (iso) => iso >= MIN_DATE && iso <= MAX_DATE && isWorkday(team, iso) : undefined });
    if (!planned.ok) return { refusal: planned.message, result: null };
    const copy = (c: CopyCall) => withExpected(c, method.definition, runProjectCopy(
      c,
      { name: args.name, methodKey: project.methodKey, methodVersion: project.methodVersion, types: typesForCopy(method.definition), projectFields: projectSheetFields(method.definition), workdays },
      planned.plan,
      {
        ...(args.shouldStop ? { shouldStop: args.shouldStop } : {}),
        ...(args.onProgress ? { onProgress: args.onProgress } : {}),
      },
    ));
    return { refusal: null, result: await copyInOneGo(call, copy, atomic) };
  } catch (e) {
    return { refusal: (e as { message?: string })?.message ?? 'La duplication n’a pas pu commencer.', result: null };
  }
}
