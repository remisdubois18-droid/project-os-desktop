/**
 * Modèle de tâche (D-716) : un élément, tout ce qui est rangé dessous et leurs enchaînements. Mêmes règles que les modèles de projet (D-695, D-696) :
 * chaque date devient un jour de travail depuis le début, chaque personne un rôle. Ici, le début est la première date de la tâche. Noyau pur.
 */
import type { MethodDefinition } from '../contracts/method';
import { copyableTypes, type ProjectCopyInput } from '../domain/project-copy';
import type { WorkCalendar } from '../domain/workdays';
import { fitTemplate, planFromTemplate, templateFromProject, type FromProjectInput, type FromProjectResult, type FromTemplateInput, type FromTemplateResult, type ProjectTemplateContent, type TemplateLosses } from '../project-templates';
import { withDescendants } from '../transfer/project-transfer';

export interface FromTaskInput {
  source: Omit<ProjectCopyInput, 'typeKeys' | 'dates'>;
  method: { key: string; version: string; name: string };
  calendar: WorkCalendar;
  /** Profils à pourvoir : leur nom devient celui du rôle (D-728). */
  profiles?: FromProjectInput['profiles'];
  rootId: string;
}

export const TASK_GONE = 'Cette tâche n’est plus dans le projet : rien à garder.';

/** `below` : sous-éléments laissés, parce qu'ils sont archivés, d'une sorte qu'un modèle ne garde pas, ou rangés sous l'un d'eux. */
export type FromTaskResult = (Extract<FromProjectResult, { ok: true }> & { below: number }) | Extract<FromProjectResult, { ok: false }>;

export function taskTemplateFrom({ source, method, calendar, profiles = [], rootId }: FromTaskInput): FromTaskResult {
  const usable = new Set(copyableTypes(source.types, source.factTypes).map((t) => t.key));
  // Sous un élément écarté, rien n'est repris : ses sous-éléments n'auraient plus leur place.
  const skipped = new Set(source.items.filter((i) => source.archivedItemIds.has(i.id) || !usable.has(i.typeKey)).map((i) => i.id));
  if (skipped.has(rootId)) return { ok: false, message: TASK_GONE };
  const ids = withDescendants(source.items, [rootId], skipped);
  if (!ids.has(rootId)) return { ok: false, message: TASK_GONE };
  const items = source.items.filter((i) => ids.has(i.id)).map((i) => ({ ...i, phase: null, methodElement: undefined, parentId: i.id === rootId ? undefined : i.parentId }));
  const made = templateFromProject({
    source: { ...source, description: '', projectFields: [], projectValues: {}, phases: [], items, runsheets: source.runsheets?.filter((r) => r.itemId !== null && ids.has(r.itemId)), links: source.links.filter((l) => ids.has(l.fromId) || ids.has(l.toId)) },
    method,
    methodRoles: [],
    profiles,
    calendar,
    typeKeys: [...new Set(items.map((i) => i.typeKey))],
    withSheet: false,
  });
  if (!made.ok) return { ok: false, message: made.message.replace('Ce projet cite', 'Cette tâche et ses sous-tâches citent').replace(' Décochez des types.', '') };
  return { ...made, below: withDescendants(source.items, [rootId]).size - ids.size };
}

/** L'élément du sommet. */
export const rootOf = (t: ProjectTemplateContent) => t.items.find((i) => i.parent === undefined)!;

export type FittedTask = { ok: true; content: ProjectTemplateContent; lost: TemplateLosses } | { ok: false; message: string };

/** Le modèle à la forme de la méthode du projet qui le reçoit ; refusé si cette méthode n'a pas le type de l'élément du sommet. */
export function fitTask(t: ProjectTemplateContent, def: MethodDefinition): FittedTask {
  const root = rootOf(t);
  const fitted = fitTemplate(t, def);
  if (!fitted.content.items.some((i) => i.key === root.key)) return { ok: false, message: `Ce modèle vient de la méthode « ${t.methodName} ». Ce projet n’a pas ce type d’élément.` };
  // Sous un élément dont le type manque, le reste se range sous le plus proche qui reste.
  const kept = new Set(fitted.content.items.map((i) => i.key));
  const parentOf = new Map(t.items.map((i) => [i.key, i.parent]));
  const above = (key: string): string | undefined => {
    let at = parentOf.get(key);
    while (at !== undefined && !kept.has(at)) at = parentOf.get(at);
    return at;
  };
  const items = fitted.content.items.map((i) => {
    const parent = above(i.key);
    return parent === undefined ? i : { ...i, parent };
  });
  return { ok: true, content: { ...fitted.content, items }, lost: fitted.lost };
}

/** Le plan de la tâche dans le projet : celui d'un modèle de projet, sans étape imposée (chaque élément va dans l'étape en cours). */
export function planTask(a: Omit<FromTemplateInput, 'sheet'>): FromTemplateResult {
  const planned = planFromTemplate(a);
  if (!planned.ok) return planned;
  return { ...planned, missing: [], plan: { ...planned.plan, description: '', projectFields: {}, items: planned.plan.items.map((i) => ({ ...i, phase: undefined, planRank: undefined })) } };
}
