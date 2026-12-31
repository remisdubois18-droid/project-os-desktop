/**
 * Mots français du contenu d'une méthode : libellés des notions du format et phrases qui décrivent un champ ou une mise à jour. Une
 * seule source pour le Studio, la page d'une version et la fiche imprimée (D-598).
 */
import { advisedDays } from '../domain/state-stay';
import type { FieldValue } from '../contracts/entities';
import type { FieldDef, FieldType, MethodDefinition, RoleKey, RollupDef, StateCategory, TransitionEffect, ViewDef, ViewKind, WorkflowStateDef } from '../contracts/method';
import { displayValue, startsToday } from '../domain/fields';
import { plural } from '../domain/text';
import { FORMAT_LABELS } from '../domain/number-format';
import { rollupWords } from '../domain/rollups';
import { scopeWords, startGroups } from '../domain/view-start';
import { viewColumn } from '../domain/view-table';
import { describeCondition, describeExpression } from './condition-builder';

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Texte court',
  longtext: 'Texte long',
  number: 'Nombre',
  boolean: 'Oui / non',
  date: 'Date',
  enum: 'Liste (un choix)',
  multienum: 'Liste (plusieurs choix)',
  person: 'Personne',
  people: 'Plusieurs personnes',
  reference: 'Référence à un élément',
  references: 'Plusieurs éléments',
  file: 'Fichier ou image',
  url: 'Lien (URL)',
};

export const CATEGORY_LABELS: Record<StateCategory, string> = {
  todo: 'À faire',
  active: 'En cours',
  done: 'Terminé',
  cancelled: 'Annulé',
};

export const ROLE_LABELS: Record<RoleKey, string> = {
  start: 'Date de début (planning)',
  due: 'Échéance (planning, calendrier)',
  date: 'Date ponctuelle (calendrier)',
  assignee: 'Responsable',
  priority: 'Priorité',
  description: 'Description principale',
};

export const VIEW_KIND_LABELS: Record<ViewKind, string> = {
  list: 'Liste',
  kanban: 'Kanban',
  timeline: 'Planning',
  calendar: 'Calendrier',
  gallery: 'Galerie',
};

/** Colonnes fixes disponibles dans une vue liste. */
export const BUILTIN_COLUMNS: Record<string, string> = { ref: 'Référence', title: 'Titre', state: 'Statut', phase: 'Étape' };

export const EFFECT_LABELS: Record<TransitionEffect['to'], string> = {
  value: 'prend la valeur',
  today: 'prend la date du jour',
  me: 'prend la personne qui change le statut',
  clear: 'est vidé',
};

/** Consigne et durée conseillée d'un statut (D-632), limite de sa colonne prise dans la fiche du projet (D-1497), en phrases. */
export const stateAdvice = (s: Pick<WorkflowStateDef, 'category' | 'description' | 'maxDays' | 'limitField'>, projectFields: readonly FieldDef[] = []): string[] => [
  ...(s.description ? [s.description] : []),
  ...(advisedDays(s) ? [`Durée conseillée : ${plural(advisedDays(s)!, 'jour', 'jours')}.`] : []),
  ...(s.limitField ? [`Limite de sa colonne au tableau : « ${projectFields.find((f) => f.key === s.limitField)?.label ?? s.limitField} » de la fiche du projet.`] : []),
];

export function describeEffect(e: TransitionEffect, fields: readonly FieldDef[]): string {
  const f = fields.find((x) => x.key === e.field);
  const value = e.to === 'value' ? ` « ${f ? displayValue(f, (e.value ?? null) as FieldValue) : String(e.value)} »` : '';
  const later = e.days ? ` plus ${plural(e.days, 'jour', 'jours')}` : '';
  return `${f?.label ?? e.field} ${EFFECT_LABELS[e.to]}${later}${value}${e.onlyIfEmpty ? ' s’il est vide' : ''}`;
}

/** Ce que D-595 ajoute à un champ, en quelques mots : ligne repliée de l'éditeur et lecture d'une méthode. */
export function fieldRuleParts(f: FieldDef, siblings: FieldDef[], stateLabels: Record<string, string> = {}): string[] {
  const ctx = { fields: siblings, stateLabels };
  const parent = siblings.find((x) => x.key === f.optionsFrom);
  return [
    ...(f.format ? [`présentation : ${FORMAT_LABELS[f.format].toLocaleLowerCase('fr-FR')}`] : []),
    ...(f.unit ? [`unité : ${f.unit}`] : []),
    ...(f.decimals !== undefined ? [`décimales montrées : ${f.decimals}`] : []),
    ...(f.visibleWhen ? [`affiché si ${describeCondition(f.visibleWhen, ctx)}`] : []),
    ...(f.requiredWhen ? [`obligatoire si ${describeCondition(f.requiredWhen, ctx)}`] : []),
    ...(f.optionsFrom ? [`choix selon « ${parent?.label ?? f.optionsFrom} »`] : []),
  ];
}

/** Détails d’un champ sur une ligne : calcul, options, règles, bornes, valeur par défaut, aide. */
export function fieldDetails(f: FieldDef, def: MethodDefinition, siblings: FieldDef[]): string {
  const parts: string[] = [];
  if (f.formula) parts.push(`calculé : ${describeExpression(f.formula, { fields: siblings })}`);
  if (f.options) parts.push(`options : ${f.options.map((o) => (o.retired ? `${o.label} (plus proposée)` : o.label)).join(', ')}`);
  const states = def.objectTypes.find((t) => t.fields === siblings)?.workflow;
  parts.push(...fieldRuleParts(f, siblings, Object.fromEntries((def.workflows.find((w) => w.key === states)?.states ?? []).map((s) => [s.key, s.label]))));
  if (f.min !== undefined) parts.push(`minimum ${f.min}`);
  if (f.max !== undefined) parts.push(`maximum ${f.max}`);
  if (f.refType) parts.push(`référence vers ${def.objectTypes.find((t) => t.key === f.refType)?.label ?? f.refType}`);
  if (startsToday(f)) parts.push('par défaut : le jour de la création');
  else if (f.defaultValue !== undefined && f.defaultValue !== null) parts.push(`par défaut : ${displayValue(f, f.defaultValue as never)}`);
  if (f.description) parts.push(f.description);
  return parts.join(' ; ');
}

/** Un total (D-611), en mots, condition comprise. */
export function rollupDetails(def: MethodDefinition, r: RollupDef): string {
  const type = def.objectTypes.find((t) => t.key === r.typeKey);
  const stateLabels = Object.fromEntries((def.workflows.find((w) => w.key === type?.workflow)?.states ?? []).map((s) => [s.key, s.label]));
  return `${rollupWords(def, r)}${r.where ? ` Condition : ${describeCondition(r.where, { fields: type?.fields ?? [], stateLabels })}.` : ''}`;
}

/** Départ d'une vue (D-597), en mots ; vide : la méthode ne règle rien. */
export function viewStartWords(def: MethodDefinition, view: ViewDef): string[] {
  const group = startGroups(def, view).find((g) => g.key === view.groupBy)?.label;
  const scope = scopeWords(def, view);
  return [
    ...(scope ? [`montre seulement : ${scope}`] : []),
    ...(view.sort ? [`triée par ${viewColumn(def, view, view.sort.key).label}${view.sort.dir === 'desc' ? ', ordre décroissant' : ''}`] : []),
    ...(group ? [view.kind === 'kanban' ? `lignes : ${group}` : `regroupée par ${group}`] : []),
    ...(view.hideClosed ? ['éléments terminés masqués'] : []),
  ];
}
