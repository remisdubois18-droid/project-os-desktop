/**
 * Libellés du détail d'un événement du Journal (W4-1, Demande 2 de W3-1) : champs et valeurs dits comme l'onglet
 * Historique du projet, avec la méthode du projet de l'événement (même lecture des définitions : `findState`,
 * `displayValue`). Jamais une clé technique à l'écran ; sans méthode connue, des libellés génériques en français.
 * Le bloc « Données de l'événement » (JSON brut, audit technique) n'en dépend pas.
 */
import type { AgendaOutcome, AgendaPurpose } from '../../../core/contracts/api/meetings';
import { AGENDA_OUTCOME_LABELS, AGENDA_PURPOSE_LABELS } from '../../../core/meetings/agenda-plan';
import type { AuditEvent } from '../../../core/contracts/api/backup';
import type { FieldValue } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { displayValue, type ItemNames } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
// BAO-8, relance 1 de 4a (D-271, CH-218) : données de l'outil d'une ligne budgétaire, nommées par leur libellé.
import { budgetToolFieldDef, budgetToolFields } from '../../../core/finance/budget-outlook';

/** Ce que le détail sait de la méthode du projet de l'événement ; `null` : projet ou méthode inconnus. */
export interface JournalMethod {
  definition: MethodDefinition;
  /** Nom des méthodes connues, par clé (valeur d'un changement de méthode). */
  names?: ReadonlyMap<string, string> | undefined;
}

export const PROJECT_STATUS_LABELS: Record<string, string> = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' };

const GENERIC_FIELDS: Record<string, string> = {
  title: 'Titre',
  state: 'État',
  name: 'Nom',
  id: 'Identifiant',
  description: 'Description',
  code: 'Code',
  status: 'Statut',
  currentPhase: 'Étape',
  phase: 'Étape', // étape d'un élément (items.update, migration) — revue g48, journal-1
  methodKey: 'Méthode',
  methodVersion: 'Version de la méthode',
  generalNotes: 'Notes générales',
};

const AGENDA_FIELDS: Record<string, string> = {
  title: 'Titre d’un point de l’ordre du jour',
  notes: 'Notes d’un point de l’ordre du jour',
  uncertain: 'Point à confirmer',
  durationMin: 'Temps prévu d’un point (minutes)',
  presenter: 'Intervenant d’un point',
  purpose: 'But d’un point',
  outcome: 'Point traité ou reporté',
};

/** Portefeuille : demandes, programmes, objectifs, essais de choix (D-575 à D-578). */
const PORTFOLIO_FIELDS: Record<string, string> = {
  sponsor: 'Commanditaire',
  owner: 'Responsable',
  startsOn: 'Début',
  endsOn: 'Fin prévue',
  dueOn: 'Échéance',
  envelope: 'Enveloppe',
  currency: 'Devise',
  budget: 'Budget',
  loadDays: 'Charge en jours',
  cost: 'Coût',
  start: 'Valeur de départ',
  target: 'Valeur à atteindre',
  value: 'Mesure',
  program: 'Programme',
  projects: 'Projets',
  direction: 'Direction',
  note: 'Remarque',
};

/** FDP-09 (D-469) : règle de conservation des projets clos (événement de l'espace). */
const RETENTION_FIELDS: Record<string, string> = { 'retention.years': 'Nombre d’années après la clôture', 'retention.mode': 'À l’échéance' };
const RETENTION_MODES: Record<string, string> = { announce: 'Signaler seulement', erase: 'Effacer' };

/** Champ personnalisé de l'objet (ou du projet) de l'événement, par la définition de sa méthode. */
function fieldDef(ev: AuditEvent, key: string, method: JournalMethod | null): FieldDef | undefined {
  if (!method) return undefined;
  if (ev.entityKind === 'project') return method.definition.projectFields.find((f) => f.key === key);
  const type = ev.itemTypeKey ? findType(method.definition, ev.itemTypeKey) : undefined;
  // BAO-8, relance 2 de 4a (CH-232) : repli sur la liste unique des clés de l'outil, même hors type budgétaire.
  return type?.fields.find((f) => f.key === key) ?? (type ? budgetToolFields(method.definition, type.key).find((f) => f.key === key) : undefined) ?? (ev.entityKind === 'item' ? budgetToolFieldDef(key) : undefined);
}

export function changeLabel(ev: AuditEvent, field: string, method: JournalMethod | null): string {
  if (PORTFOLIO_FIELDS[field] && ev.entityKind.startsWith('portfolio_')) return PORTFOLIO_FIELDS[field]!;
  if (GENERIC_FIELDS[field]) return GENERIC_FIELDS[field]!;
  if (RETENTION_FIELDS[field]) return RETENTION_FIELDS[field]!;
  const key = field.replace(/^fields\./, '');
  if (field.startsWith('fields.')) return fieldDef(ev, key, method)?.label ?? 'Champ personnalisé';
  const agenda = /^agenda\.[^.]+\.(title|notes|uncertain|durationMin|presenter|purpose|outcome)$/.exec(field);
  if (agenda) return AGENDA_FIELDS[agenda[1]!]!;
  const planned = /^phases\.(.+)\.plannedEnd$/.exec(field);
  if (planned) {
    const phase = method?.definition.phases.find((p) => p.key === planned[1]);
    return phase ? `Fin prévue de l’étape « ${phase.label} »` : 'Fin prévue d’une étape';
  }
  // Absence datée du titulaire (mandat D-288, j4a) : jamais l'identifiant ; la valeur dit les dates, le titulaire et les délégataires.
  const absence = /^absences\.([^.]+)\.[^.]+$/.exec(field);
  if (absence) {
    const label = method?.definition.projectRoles?.find((r) => r.key === absence[1])?.label;
    return label ? `Absence du titulaire du rôle « ${label} »` : 'Absence du titulaire d’un rôle du projet';
  }
  const role = /^roles\.([^.]+)(\.accountId)?$/.exec(field);
  if (role) {
    const label = method?.definition.projectRoles?.find((r) => r.key === role[1])?.label;
    const base = label ? `Rôle « ${label} »` : 'Rôle du projet';
    return role[2] ? `${base} : compte associé` : base;
  }
  // Champ propre à un module, sans libellé connu : jamais la clé.
  return 'Autre information';
}

/** L'événement change un « lien vers un élément » : il faut les éléments du projet pour dire lesquels. */
export const changesLink = (ev: AuditEvent, method: JournalMethod | null): boolean => ev.changes.some((c) => c.field.startsWith('fields.') && fieldDef(ev, c.field.slice(7), method)?.type === 'reference');

export function changeValue(ev: AuditEvent, field: string, v: unknown, method: JournalMethod | null, names?: ItemNames): string {
  if (v === null || v === undefined || v === '') return '(vide)';
  if (field === 'status') return PROJECT_STATUS_LABELS[String(v)] ?? String(v);
  if (field === 'retention.mode') return RETENTION_MODES[String(v)] ?? String(v);
  if (field === 'currentPhase' || field === 'phase') return method?.definition.phases.find((p) => p.key === v)?.label ?? 'une étape de la méthode';
  if (field === 'state') {
    const wf = method && ev.itemTypeKey ? findWorkflow(method.definition, ev.itemTypeKey) : undefined;
    return findState(wf, String(v))?.label ?? String(v);
  }
  if (field === 'methodKey') return method?.names?.get(String(v)) ?? String(v);
  if (/^roles\..+\.accountId$/.test(field)) return 'un compte';
  const planned = /^agenda\.[^.]+\.(purpose|outcome)$/.exec(field);
  if (planned) return (planned[1] === 'purpose' ? AGENDA_PURPOSE_LABELS[v as AgendaPurpose] : AGENDA_OUTCOME_LABELS[v as AgendaOutcome]) ?? String(v);
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (field.startsWith('fields.')) {
    const text = displayValue(fieldDef(ev, field.slice(7), method), v as FieldValue, names);
    if (text) return text;
  }
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
