/**
 * « À faire cette semaine » de « Mon travail » (UC-15, chantier MT-SEMAINE) : éléments non terminés dont l'échéance tombe dans la
 * fenêtre de la semaine de l'écran (aujourd'hui et les six jours suivants, jours civils — la même fenêtre que « Réunions de la
 * semaine »). Un élément déjà en retard (échéance avant aujourd'hui) n'y figure pas : la borne basse est aujourd'hui.
 * Même règle que « En retard » et « À venir » du tableau de bord (`openDue`) : seul le rôle « échéance » compte, pour ne pas confondre
 * une date de réunion ou de début avec une échéance. Un travail sans échéance, mais confié à quelqu'un et prévu un jour de la fenêtre (session de
 * formation, mise en production, changement, somme attendue), y entre aussi, avec le nom de sa date (`dateLabel`, D-1225) : il n'est jamais dit en retard.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveComplianceConfig } from '../compliance/config';
import { cockpitEntry, byDateThenRef, openDue, viewCardEntries, type CockpitEntry } from './cockpit';
import { isIsoDate } from './dates';
import { happenedFields } from './happened-fields';
import { dayAhead, dayFields } from './last-day';
import { findType, findWorkflow, stateCategory } from './method-model';
import { dueDate, hasDueRule, isFreeCard, isSetAside, type BoardMarks } from './work-due';

const has = (type: ObjectTypeDef, ...traits: ObjectTypeDef['traits']): boolean => type.traits.some((t) => traits.includes(t));
const isOpen = (def: MethodDefinition, item: Item): boolean => !item.deletedAt && !['done', 'cancelled'].includes(stateCategory(def, item.typeKey, item.state) ?? '');

/** Jour prévu d'un élément sans échéance, et le nom de cette date ; une date qui dit un fait passé (« payé le ») n'en est pas une. */
function plannedDay(def: MethodDefinition, item: Item, today: string): { date: string; label: string } | null {
  const type = findType(def, item.typeKey);
  if (!type) return null;
  const said = (key: string | undefined, date: unknown = key && item.fields[key]) => {
    const field = type.fields.find((f) => f.key === key);
    return field && isIsoDate(date) && !happenedFields(def, type.key).has(field.key) ? { date, label: field.label } : null;
  };
  const ahead = dayAhead(def, item, today);
  if (ahead !== null) return said(dayFields(def, type.key)?.last, ahead);
  const check = resolveComplianceConfig(def).config?.requirements;
  return said(type.roles?.date) ?? (check?.typeKey === type.key ? said(check.nextCheckField) : null) ?? said(type.roles?.start);
}

/** Éléments ouverts à échéance dans `[from, to]` (inclus), et travail prévu ces jours-là, triés par date puis référence. */
export function dueThisWeek(def: MethodDefinition, items: Item[], from: string, to: string, today = from): CockpitEntry[] {
  // Définition partielle (méthode réduite, double d'essai) : aucun type, donc rien à montrer, sans planter le chargement.
  const types = def.objectTypes ?? [];
  if (types.length === 0) return [];
  const decisions = new Set(types.filter((t) => has(t, 'decision')).map((t) => t.key)); // elles ont leur propre encart
  // Les réunions aussi ; un type que personne ne porte (devis, commande) n'est pas un travail de la semaine.
  const planned = new Set(types.filter((t) => t.workflow && t.roles?.assignee && !hasDueRule(def, t) && !has(t, 'decision', 'meeting')).map((t) => t.key));
  const inside = (e: CockpitEntry): boolean => e.date !== null && e.date >= from && e.date <= to;
  const due = openDue(def, items.filter((i) => !decisions.has(i.typeKey))).filter(inside);
  const others = items.filter((i) => planned.has(i.typeKey) && isOpen(def, i)).map((i) => plannedEntry(def, i, today)).filter(inside);
  return others.length === 0 ? due : [...due, ...others].sort(byDateThenRef);
}

function plannedEntry(def: MethodDefinition, item: Item, today: string): CockpitEntry {
  const day = plannedDay(def, item, today);
  return { ...cockpitEntry(def, item, day?.date ?? null), ...(day ? { dateLabel: day.label } : {}) };
}

/**
 * « Tous mes éléments ouverts » de « Mon travail » (constat UX-N11, D-422 ; D-1225) : tous les éléments ouverts, avec ou sans échéance, décisions et jalons
 * compris, par date puis référence. Les réunions ont leur propre liste. Un type sans statut de fin (fournisseur, formation du catalogue) n'est jamais fini :
 * il n'est pas un travail ouvert, sauf s'il porte une échéance.
 */
export function openWork(def: MethodDefinition, items: Item[], today: string): CockpitEntry[] {
  const closes = (t: ObjectTypeDef): boolean => findWorkflow(def, t.key)?.states.some((s) => s.category === 'done' || s.category === 'cancelled') === true;
  const types = new Map((def.objectTypes ?? []).filter((t) => !has(t, 'meeting') && !isFreeCard(def, t.key) && (hasDueRule(def, t) || closes(t))).map((t) => [t.key, t]));
  return items
    .filter((i) => types.has(i.typeKey) && isOpen(def, i))
    .map((i) => {
      const due = hasDueRule(def, types.get(i.typeKey)!) ? dueDate(def, i) : null;
      return due === null ? plannedEntry(def, i, today) : cockpitEntry(def, i, due);
    })
    .sort(byDateThenRef);
}

/**
 * Cartes ouvertes d'un tableau sans statuts, avec leur échéance (`null` sans date), par date puis référence. Elles entrent dans les listes de
 * la personne ; les nombres du projet ne les comptent pas (D-69).
 */
export function openFreeCards(def: MethodDefinition, items: Item[], marks: BoardMarks): CockpitEntry[] {
  const typeKeys = (def.objectTypes ?? []).filter((t) => isFreeCard(def, t.key)).map((t) => t.key);
  const open = items.filter((i) => typeKeys.includes(i.typeKey) && !isSetAside(def, i, marks));
  const due = new Map(open.map((i) => [i.id, dueDate(def, i)]));
  return viewCardEntries(def, typeKeys, open, { limit: open.length })
    .entries.map((e) => ({ ...e, date: due.get(e.id) ?? null }))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
}
