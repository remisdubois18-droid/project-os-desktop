/**
 * Dépendances entre objets, y compris entre projets (UC-21) : lecture des liens `depends_on` du noyau
 * (`fromId` dépend de `toId`) et détection des conflits, chacun expliqué. Aucune règle propre à une organisation :
 * les dates sont lues par les rôles du type (`start`, `due`, à défaut `date`), les états par leur catégorie.
 * Un conflit ne concerne qu'un élément aval encore ouvert : une fois l'aval terminé ou annulé, il n'y a plus rien
 * à arbitrer. Fonctions pures : la date du jour est un paramètre.
 */
import type { Item, Link, LinkEnd, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { DependencyConflict, DependencyEdge, DependencyEnd } from '../contracts/api/portfolio';
import { MASKED_PROJECT_LABEL } from '../access/masking';
import { formatDateFr } from '../domain/dates';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';

export const DEPENDENCY_KIND = 'depends_on';

/**
 * Mention d'une extrémité de remplacement ou réduite : vraie sur une copie (charge servie par le lien, objet cible absent du
 * poste) comme sur un poste qui détient le projet (objet que le compte ne lit pas — EQUIPE-DROITS, étape 1b, décision 3 de la
 * coordination, D-274 ; avant : « hors de la copie détenue »).
 */
export const REPLACEMENT_END_LABEL = 'non consultable ici';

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
    start: roleDate(findType(def, item.typeKey), item.fields, 'start'),
    due: roleDate(findType(def, item.typeKey), item.fields, 'due', 'date'),
    projectId: project.id,
    projectName: project.name,
    projectStatus: project.status,
    nature: 'real',
  };
}

/**
 * Extrémité de remplacement (lot L5-4, arbitrage REP-20261009-1030 §1-3) : la charge D8 servie par le lien
 * (`link_ends`, lue en base — ligne présente et objet absent d'`items`, même condition que `isReplacementEnd`,
 * MC108) et rien d'autre — référence, titre, état, catégorie, « supprimé » ; jamais de nom ni de statut de projet,
 * de type ni de dates (champs neutres). Non ouvrable à l'écran : `nature: 'replacement'` le dit aux affichages.
 */
export function replacementEnd(end: LinkEnd): DependencyEnd {
  return {
    itemId: end.itemId,
    ref: end.ref,
    title: end.title,
    deleted: end.deleted,
    typeLabel: '',
    stateLabel: end.stateLabel,
    category: end.category,
    start: null,
    due: null,
    projectId: end.projectId,
    projectName: MASKED_PROJECT_LABEL,
    projectStatus: 'active',
    nature: 'replacement',
  };
}

const isOpen = (e: DependencyEnd) => e.category === 'todo' || e.category === 'active' || e.category === null;
// Une extrémité de remplacement n'a pas de projet à nommer : la charge D8 est sa seule donnée (rien au-delà, §5).
const name = (e: DependencyEnd, other: DependencyEnd) =>
  `${e.ref} « ${e.title} »${e.nature === 'replacement' ? ` (${REPLACEMENT_END_LABEL})` : e.projectId !== other.projectId ? ` (projet ${e.projectName})` : ''}`;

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

/**
 * Arêtes de dépendance avec leurs conflits ; les liens dont une extrémité est introuvable sont ignorés — sauf
 * l'extrémité de remplacement (lot L5-4) : quand l'objet amont est hors de la copie détenue, le lien porte sa
 * charge (`toEnd`, servie par `links.list` — le vrai objet prime dès qu'il est détenu, D4) et l'arête est
 * construite sur elle, jamais ignorée. Seul l'amont a un remplacement : `link_ends` décrit la cible (`to_id`) ;
 * l'aval (`from_id`, clé étrangère conservée) est toujours présent.
 */
export function buildEdges(links: Link[], ctx: EdgeContext, today: string): DependencyEdge[] {
  const edges: DependencyEdge[] = [];
  for (const l of links) {
    if (l.kind !== DEPENDENCY_KIND) continue;
    const from = ctx.item(l.fromId);
    const to = ctx.item(l.toId);
    if (!from || (!to && !l.toEnd)) continue;
    const downstream = dependencyEnd(from.item, from.def, from.project);
    const upstream = to ? dependencyEnd(to.item, to.def, to.project) : replacementEnd(l.toEnd!);
    // GANTT-LIENS (D-258, question 2) : pour un lien autre que « fin → début, 0 jour », les dates ne sont pas comparées ici (elles le sont dans le
    // Gantt du projet) ; « amont supprimé », « amont annulé » et « amont en retard » restent.
    const typed = (l.dependencyType !== undefined && l.dependencyType !== 'fs') || (l.lagDays !== undefined && l.lagDays !== 0);
    const conflicts = dependencyConflicts(downstream, upstream, today);
    edges.push({
      linkId: l.id,
      linkProjectId: l.projectId,
      downstream,
      upstream,
      crossProject: downstream.projectId !== upstream.projectId,
      conflicts: typed ? conflicts.filter((c) => c.kind !== 'upstream_after_start' && c.kind !== 'upstream_after_due') : conflicts,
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
  'Lien début → début, fin → fin, début → fin ou avec décalage : dates contrôlées dans le Gantt du projet.',
  'Un élément non consultable ici (absent de la copie détenue, ou élément d’un autre projet que votre compte ne lit pas) est montré par sa référence, son titre et son état — jamais son projet ; il n’est pas ouvrable et les conflits sont calculés sur ces seules données.',
];
