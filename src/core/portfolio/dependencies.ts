/**
 * Dépendances entre objets, y compris entre projets (UC-21) : lecture des liens `depends_on` du noyau
 * (`fromId` dépend de `toId`) et détection des conflits, chacun expliqué. Aucune règle propre à une organisation :
 * les dates sont lues par les rôles du type (`start`, `due`, à défaut `date`), les états par leur catégorie.
 * Un conflit ne concerne qu'un élément aval encore ouvert : une fois l'aval terminé ou annulé, il n'y a plus rien
 * à arbitrer. Fonctions pures : la date du jour est un paramètre.
 */
import type { Item, Link, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { DependencyConflict, DependencyEdge, DependencyEnd } from '../contracts/api/portfolio';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';

export const DEPENDENCY_KIND = 'depends_on';

function roleDate(def: MethodDefinition, item: Item, ...roles: ('start' | 'due' | 'date')[]): string | null {
  const type = findType(def, item.typeKey);
  for (const r of roles) {
    const key = type?.roles?.[r];
    const v = key ? item.fields[key] : undefined;
    if (isIsoDate(v)) return v;
  }
  return null;
}

/** Extrémité d'une dépendance, décrite selon la méthode de son projet. */
export function dependencyEnd(item: Item, def: MethodDefinition, project: Project): DependencyEnd {
  const type = findType(def, item.typeKey);
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  return {
    itemId: item.id,
    ref: item.ref,
    title: item.title,
    deleted: !!item.deletedAt,
    typeLabel: type?.label ?? item.typeKey,
    stateLabel: state?.label ?? null,
    category: state?.category ?? null,
    start: roleDate(def, item, 'start'),
    due: roleDate(def, item, 'due', 'date'),
    projectId: project.id,
    projectName: project.name,
    projectStatus: project.status,
  };
}

const isOpen = (e: DependencyEnd) => e.category === 'todo' || e.category === 'active' || e.category === null;
const name = (e: DependencyEnd, other: DependencyEnd) => `${e.ref} « ${e.title} »${e.projectId !== other.projectId ? ` (projet ${e.projectName})` : ''}`;

/** Conflits d'une dépendance : `downstream` dépend de `upstream`. */
export function dependencyConflicts(downstream: DependencyEnd, upstream: DependencyEnd, today: string): DependencyConflict[] {
  if (downstream.deleted || !isOpen(downstream)) return [];
  const up = name(upstream, downstream);
  const down = name(downstream, upstream);
  if (upstream.deleted) return [{ kind: 'upstream_deleted', message: `L’élément amont ${up} a été supprimé : ${down} dépend d’un élément qui n’existe plus.` }];
  if (upstream.category === 'cancelled') {
    return [{ kind: 'upstream_cancelled', message: `L’élément amont ${up} est annulé (${upstream.stateLabel ?? 'annulé'}) : ${down} en dépend encore.` }];
  }
  if (upstream.category === 'done') return [];
  const out: DependencyConflict[] = [];
  if (upstream.due && upstream.due < today) {
    out.push({ kind: 'upstream_overdue', message: `L’élément amont ${up} est en retard : échéance du ${formatDateFr(upstream.due)} dépassée et il n’est pas terminé.` });
  }
  if (upstream.due && downstream.start && upstream.due > downstream.start) {
    out.push({
      kind: 'upstream_after_start',
      message: `L’échéance de l’amont ${up} (${formatDateFr(upstream.due)}) dépasse le début de l’aval ${down} (${formatDateFr(downstream.start)}).`,
    });
  } else if (upstream.due && !downstream.start && downstream.due && upstream.due > downstream.due) {
    out.push({
      kind: 'upstream_after_due',
      message: `L’échéance de l’amont ${up} (${formatDateFr(upstream.due)}) dépasse l’échéance de l’aval ${down} (${formatDateFr(downstream.due)}).`,
    });
  }
  return out;
}

export interface EdgeContext {
  item(id: string): { item: Item; def: MethodDefinition; project: Project } | null;
}

/** Arêtes de dépendance avec leurs conflits ; les liens dont une extrémité est introuvable sont ignorés. */
export function buildEdges(links: Link[], ctx: EdgeContext, today: string): DependencyEdge[] {
  const edges: DependencyEdge[] = [];
  for (const l of links) {
    if (l.kind !== DEPENDENCY_KIND) continue;
    const from = ctx.item(l.fromId);
    const to = ctx.item(l.toId);
    if (!from || !to) continue;
    const downstream = dependencyEnd(from.item, from.def, from.project);
    const upstream = dependencyEnd(to.item, to.def, to.project);
    edges.push({
      linkId: l.id,
      linkProjectId: l.projectId,
      downstream,
      upstream,
      crossProject: downstream.projectId !== upstream.projectId,
      conflicts: dependencyConflicts(downstream, upstream, today),
      createdAt: l.createdAt,
      createdBy: l.createdBy,
    });
  }
  return edges.sort((a, b) => Number(b.conflicts.length > 0) - Number(a.conflicts.length > 0) || a.downstream.ref.localeCompare(b.downstream.ref, 'fr', { numeric: true }));
}

export const DEPENDENCY_RULES = [
  '« A dépend de B » : B (amont) est nécessaire à A (aval). Le lien appartient au projet de A ; B peut appartenir à un autre projet.',
  'Conflit signalé seulement si l’aval est encore ouvert : amont supprimé ou annulé ; amont non terminé dont l’échéance est dépassée ; échéance de l’amont postérieure au début de l’aval (ou, sans début, à son échéance).',
  'Dates lues par les rôles de la méthode de chaque projet : début (rôle « start »), échéance (rôle « due », à défaut « date »).',
  'Dépendances circulaires refusées à la création (noyau).',
];
