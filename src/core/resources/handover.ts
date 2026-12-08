/**
 * Relève d'une personne indisponible (mandat D-288, tranche l4-5 ; S12-a, S12-b) — règle unique, noyau pur (sans base, sans horloge, sans écran).
 * Non exportée par `./index` (import direct de ce module).
 *
 * Une action est **à reprendre** si toutes ces conditions sont vraies :
 * - son projet est actif et modifiable (`projectWritable` : ni clos, ni archivé, ni copie partielle, ni copie rendue) et n'est pas supprimé ;
 *   le projet a été **lu** par le compte (l'appelant ne passe que les projets lus) ;
 * - l'élément est vivant (non supprimé) et ouvert : catégorie d'état « à faire », « en cours » ou sans workflow (`null`), comme le cockpit ;
 * - son type porte le trait `action` ;
 * - son champ « responsable » (`roles.assignee`) est **égal** au nom de la personne : égalité stricte, sans normalisation (règle de
 *   `designatedOn`, `core/access/designation.ts`) — « paul » ne désigne pas « Paul ».
 *
 * Autres cas :
 * - la personne citée **seulement** dans un autre champ « personne » d'une action ouverte (`designatedOn`) : l'élément est listé « à revoir dans la
 *   fiche », jamais coché ni réécrit ;
 * - projets clos, archivés ou copies : leurs actions ne sont pas proposées ; elles sont comptées et dites (projet nommé : il est lu) ;
 * - parts d'affectation de la personne (`resources.project`) : dites, jamais modifiées (Q17 ouverte).
 *
 * Seul le champ « responsable » est réécrit (`handoverFields`) ; aucune autre valeur, aucun autre champ « personne ».
 */
import { designatedOn, designationFieldsOf } from '../access/designation';
import type { Item, Project } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { OPEN_STATE_CATEGORIES } from '../domain/dashboard';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import { projectWritable } from '../domain/project-writable';
import { plural } from '../domain/text';

/** Projet lu par le compte, sa méthode, ses éléments lus, et les parts d'affectation de la personne (lues ; `null` : non lues). */
export interface HandoverProjectInput {
  project: Pick<Project, 'id' | 'name' | 'status'> & { copy?: true | undefined; handedBack?: Project['handedBack'] | undefined; deletedAt?: string | undefined };
  def: MethodDefinition;
  items: readonly Item[];
  parts?: readonly { itemId: string; percent: number }[] | null | undefined;
}

/** Action à reprendre : ce qu'il faut pour l'écrire (révision lue, champ « responsable ») et la citer. */
export interface HandoverCandidate {
  projectId: string;
  projectName: string;
  itemId: string;
  ref: string;
  title: string;
  rev: number;
  /** Clé du champ « responsable » (`roles.assignee`) : le seul champ réécrit. */
  field: string;
  /** Échéance (rôle `due`), pour le message ; `null` sans date. */
  due: string | null;
}

/** Action où la personne est citée seulement dans un autre champ « personne » : à revoir dans la fiche. */
export interface HandoverReview {
  projectId: string;
  projectName: string;
  itemId: string;
  ref: string;
  title: string;
  /** Libellés des champs qui citent la personne. */
  fields: string[];
}

/** Actions de la personne dans un projet non modifiable : non proposées, comptées. */
export interface HandoverSkipped {
  projectId: string;
  projectName: string;
  why: 'closed' | 'archived' | 'copy';
  refs: string[];
}

/** Part d'affectation de la personne sur un élément (dite, jamais changée). */
export interface HandoverPart {
  projectName: string;
  ref: string;
  title: string;
  percent: number;
}

export interface HandoverPlan {
  person: string;
  candidates: HandoverCandidate[];
  review: HandoverReview[];
  skipped: HandoverSkipped[];
  parts: HandoverPart[];
}

/** Ouvert : catégories ouvertes du tableau de bord, ou élément sans workflow (comme le cockpit). */
const OPEN: readonly (StateCategory | null)[] = [...OPEN_STATE_CATEGORIES, null];

/** Élément vivant, ouvert, d'un type qui porte le trait `action`. */
function openAction(def: MethodDefinition, item: Item): boolean {
  if (item.deletedAt) return false;
  const type = findType(def, item.typeKey);
  if (!type || !type.traits.includes('action')) return false;
  return OPEN.includes(stateCategory(def, item.typeKey, item.state));
}

/** Clé du champ « responsable » de l'élément, si sa valeur est exactement `person`. */
function assigneeField(def: MethodDefinition, item: Item, person: string): string | null {
  const key = findType(def, item.typeKey)?.roles?.assignee;
  if (!key || person === '') return null;
  return item.fields[key] === person ? key : null;
}

function skippedWhy(p: HandoverProjectInput['project']): HandoverSkipped['why'] {
  if (p.copy === true || p.handedBack !== undefined) return 'copy';
  return p.status === 'archived' ? 'archived' : 'closed';
}

/** Actions à reprendre, à revoir, non proposées, et parts de la personne, dans l'ordre des projets donnés puis des éléments. */
export function handoverPlan(person: string, projects: readonly HandoverProjectInput[]): HandoverPlan {
  const plan: HandoverPlan = { person, candidates: [], review: [], skipped: [], parts: [] };
  for (const p of projects) {
    if (p.project.deletedAt) continue;
    const writable = projectWritable(p.project);
    const refs: string[] = [];
    for (const item of p.items) {
      if (!openAction(p.def, item)) continue;
      const field = assigneeField(p.def, item, person);
      if (!writable) {
        if (field) refs.push(item.ref);
        continue;
      }
      if (field) {
        plan.candidates.push({
          projectId: p.project.id,
          projectName: p.project.name,
          itemId: item.id,
          ref: item.ref,
          title: item.title,
          rev: item.rev,
          field,
          due: roleDate(findType(p.def, item.typeKey), item.fields, 'due'),
        });
      } else if (designatedOn({ typeKey: item.typeKey, subject: { fields: item.fields } }, person, p.def)) {
        // Champs qui désignent (règle de `designationFieldsOf`) et qui citent la personne, par leur libellé.
        const type = findType(p.def, item.typeKey)!;
        const keys = (designationFieldsOf(p.def).get(item.typeKey) ?? []).filter((k) => citing(item.fields[k], person));
        const fields = keys.map((k) => type.fields.find((f) => f.key === k)?.label ?? k);
        plan.review.push({ projectId: p.project.id, projectName: p.project.name, itemId: item.id, ref: item.ref, title: item.title, fields });
      }
    }
    if (!writable) {
      if (refs.length > 0) plan.skipped.push({ projectId: p.project.id, projectName: p.project.name, why: skippedWhy(p.project), refs });
      continue;
    }
    for (const part of p.parts ?? []) {
      const it = p.items.find((i) => i.id === part.itemId && !i.deletedAt);
      if (it) plan.parts.push({ projectName: p.project.name, ref: it.ref, title: it.title, percent: part.percent });
    }
  }
  return plan;
}

/** Même comparaison que `designatedOn` : égalité stricte, ou présence dans une valeur tableau. */
const citing = (value: unknown, person: string): boolean => (Array.isArray(value) ? value.includes(person) : value === person);

/** Champ réécrit : le seul champ « responsable », avec le nouveau nom. */
export const handoverFields = (c: Pick<HandoverCandidate, 'field'>, to: string): Record<string, string> => ({ [c.field]: to });
/** Valeur d'avant du champ réécrit (pour « Annuler »). */
export const handoverBefore = (c: Pick<HandoverCandidate, 'field'>, from: string): Record<string, string> => ({ [c.field]: from });

/* ------------------------------------------------------------------ Raisons de refus */

export const REFUSED_STALE = 'révision dépassée : l’élément a changé depuis sa lecture';
export const REFUSED_DELETED = 'élément supprimé depuis sa lecture';
export const REFUSED_RIGHT = 'votre compte ne peut pas modifier cet élément';
export const REFUSED_CLOSED = 'son projet n’est plus modifiable (clos, archivé, ou copie)';

/**
 * Raison d'un refus d'écriture, d'après l'élément relu après le refus (`deleted`, `stale` : révision changée) et le message du noyau ; un refus de
 * droit se reconnaît à « Accès refusé », un projet devenu non modifiable à `closed` (projet relu non modifiable). Sinon, le message tel quel.
 */
export function refusalWhy(a: { deleted: boolean; stale: boolean; message: string; closed?: boolean }): string {
  if (a.deleted) return REFUSED_DELETED;
  if (a.stale) return REFUSED_STALE;
  if (a.closed) return REFUSED_CLOSED;
  if (/^Accès refusé/.test(a.message)) return REFUSED_RIGHT;
  return a.message;
}

/* ------------------------------------------------------------------ Textes (une seule source : écran, essais, guide) */

export const HANDOVER_INTRO =
  'Actions ouvertes dont la personne est responsable, dans les projets actifs que vous lisez. Seul le champ « responsable » est réécrit ; un seul « Annuler » défait la relève.';
export const HANDOVER_NONE = 'Aucune action ouverte à reprendre dans les projets actifs que vous lisez.';

export const takenOverText = (to: string): string => `repris par ${to}`;

export const reviewText = (r: HandoverReview, person: string): string =>
  `${r.ref} ${r.title} (${r.projectName}) : ${person} est cité dans ${r.fields.map((f) => `« ${f} »`).join(', ')} — à revoir dans la fiche, non réaffectée.`;

export function skippedText(skipped: readonly HandoverSkipped[]): string | null {
  const count = skipped.reduce((s, x) => s + x.refs.length, 0);
  if (count === 0) return null;
  const list = skipped.map((s) => `${s.projectName} : ${s.refs.join(', ')}`).join(' ; ');
  return `Non proposées : ${plural(count, 'action dans un projet clos, archivé ou une copie', 'actions dans des projets clos, archivés ou des copies')} (${list}).`;
}

export function partsText(person: string, parts: readonly HandoverPart[]): string | null {
  if (parts.length === 0) return null;
  return `Parts d’affectation de ${person}, gardées telles quelles (la relève ne les change pas) : ${parts.map((p) => `${p.ref} ${p.title} (${p.projectName}) ${p.percent} %`).join(', ')}.`;
}

/** Compte rendu d'une relève : « N réaffectées, M refusées » et pourquoi. */
export function resultText(r: { to: string; written: readonly { ref: string; projectName: string }[]; refused: readonly { ref: string; projectName: string; why: string }[] }): string {
  const written = plural(r.written.length, 'réaffectée', 'réaffectées', 'aucune réaffectée');
  const refused =
    r.refused.length === 0 ? 'aucune refusée' : `${plural(r.refused.length, 'refusée', 'refusées')} : ${r.refused.map((x) => `${x.ref} (${x.projectName}) — ${x.why}`).join(' ; ')}`;
  const undo = r.written.length > 0 ? ' Un seul « Annuler » défait la relève.' : '';
  return `${written}${r.written.length > 0 ? ` à ${r.to}` : ''}, ${refused}.${undo}`;
}
