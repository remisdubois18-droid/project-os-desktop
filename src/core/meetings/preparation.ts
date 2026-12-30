/**
 * Dossier de préparation d'une réunion (UC-29) : calculé à partir des données réelles du projet.
 * Fonction pure : le backend fournit les objets, propositions et liens ; l'interface affiche.
 * Seules les catégories d'état, les traits et les rôles de champs sont utilisés (aucun libellé métier).
 */
import type { MeetingHours, Preparation, PreparationEntry, PreparationSection } from '../contracts/api/meetings';
import type { Item, Link, Proposal } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays, formatDateFr, isIsoDate, localDay } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { DECIDED_IN } from '../raid/decisions';
import { findState, findType, findWorkflow, roleDate, roleField, roleValue, stateCategory } from '../domain/method-model';
import { dueOr } from '../domain/work-due';
import { compareMeetingStart } from './order';

/** Horizon « proche de l'échéance », en jours après la date de référence. */
export const DUE_SOON_DAYS = 14;

export interface PreparationInput {
  method: MethodDefinition;
  meeting: Item;
  /** Objets non supprimés du projet (y compris les réunions). */
  items: Item[];
  /** Propositions en attente du projet. */
  pendingProposals: Proposal[];
  /** Liens du projet : éléments nés en réunion (`produced_by`) et décisions qui y sont prises (`decided_in`). */
  links: Link[];
  /** Objets déjà traités par l'ordre du jour de la réunion. */
  agendaItemIds: Iterable<string>;
  /** Date du jour (AAAA-MM-JJ), utilisée si la réunion n'a pas de date. */
  today: string;
  /** Heures des réunions du projet, par identifiant : elles départagent celles d'un même jour. */
  meetingHours?: ReadonlyMap<string, MeetingHours>;
}

export function meetingDate(method: MethodDefinition, item: Item): string | null {
  return roleDate(findType(method, item.typeKey), item.fields, 'date');
}

function isMeeting(method: MethodDefinition, item: Item): boolean {
  return !!findType(method, item.typeKey)?.traits.includes('meeting');
}

function isOpen(method: MethodDefinition, item: Item): boolean {
  const c = stateCategory(method, item.typeKey, item.state);
  return c !== 'done' && c !== 'cancelled';
}

/**
 * Réunion précédente : dernière réunion non annulée placée avant celle-ci, par la date, l'heure de début, puis l'ordre de création.
 * Les réunions sans date ne sont pas prises en compte.
 */
export function previousMeeting(method: MethodDefinition, meeting: Item, items: Item[], hours?: ReadonlyMap<string, MeetingHours>): Item | null {
  const placed = (i: Item) => ({ i, date: meetingDate(method, i), hours: hours?.get(i.id) });
  const order = (a: ReturnType<typeof placed>, b: ReturnType<typeof placed>) => compareMeetingStart(a, b) || a.i.createdAt.localeCompare(b.i.createdAt);
  const here = placed(meeting);
  if (!here.date) return null;
  const before = items
    .filter((i) => i.id !== meeting.id && !i.deletedAt && isMeeting(method, i))
    .filter((i) => stateCategory(method, i.typeKey, i.state) !== 'cancelled')
    .map(placed)
    .filter((x) => !!x.date && order(x, here) < 0)
    .sort(order);
  return before.at(-1)?.i ?? null;
}

function describe(method: MethodDefinition, item: Item): string {
  const type = findType(method, item.typeKey);
  const parts: string[] = [];
  if (type) parts.push(type.label);
  const state = findState(findWorkflow(method, item.typeKey), item.state);
  if (state) parts.push(state.label);
  const assignee = roleValue(type, 'assignee', item.fields);
  if (assignee) parts.push(`${roleField(type, 'assignee')?.label ?? 'Responsable'} : ${displayValue(roleField(type, 'assignee'), assignee as string)}`);
  const due = roleValue(type, 'due', item.fields);
  if (isIsoDate(due)) parts.push(`${roleField(type, 'due')?.label ?? 'Échéance'} : ${formatDateFr(due)}`);
  return parts.join(' · ');
}

export function buildPreparation(input: PreparationInput): Preparation {
  const { method, meeting } = input;
  const ref = meetingDate(method, meeting) ?? input.today;
  const soon = addDays(ref, DUE_SOON_DAYS);
  const inAgenda = new Set(input.agendaItemIds);
  const others = input.items.filter((i) => i.id !== meeting.id && !i.deletedAt && !isMeeting(method, i));
  const hasTrait = (i: Item, trait: 'action' | 'decision') => !!findType(method, i.typeKey)?.traits.includes(trait);
  const entry = (i: Item): PreparationEntry => ({
    itemId: i.id,
    proposalId: null,
    ref: i.ref,
    title: i.title,
    detail: describe(method, i),
    inAgenda: inAgenda.has(i.id),
  });
  const due = (i: Item): string | null => {
    const v = roleValue(findType(method, i.typeKey), 'due', i.fields);
    return dueOr(method, i, isIsoDate(v) ? v : null);
  };
  const byDue = (a: Item, b: Item) => (due(a) ?? '9999').localeCompare(due(b) ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true });

  const openActions = others.filter((i) => hasTrait(i, 'action') && isOpen(method, i));
  const overdue = openActions.filter((i) => (due(i) ?? '9999') < ref).sort(byDue);
  const dueSoon = openActions.filter((i) => {
    const d = due(i);
    return !!d && d >= ref && d <= soon;
  }).sort(byDue);
  const listed = new Set([...overdue, ...dueSoon].map((i) => i.id));
  const remaining = openActions.filter((i) => !listed.has(i.id)).sort(byDue);
  const decisions = others.filter((i) => hasTrait(i, 'decision') && isOpen(method, i)).sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));

  const sections: PreparationSection[] = [
    { key: 'overdue', title: 'Actions en retard', entries: overdue.map(entry) },
    { key: 'due_soon', title: `Actions à échéance dans les ${DUE_SOON_DAYS} jours`, entries: dueSoon.map(entry) },
    { key: 'open_actions', title: 'Autres actions ouvertes', entries: remaining.map(entry) },
    { key: 'decisions_pending', title: 'Décisions à instruire', entries: decisions.map(entry) },
    {
      key: 'proposals_pending',
      title: 'Propositions en attente d’examen',
      entries: input.pendingProposals
        .filter((p) => p.status === 'pending' && p.sourceId !== meeting.id)
        .map((p) => ({
          itemId: null,
          proposalId: p.id,
          ref: null,
          title: p.payload.title,
          detail: `Proposition (${findType(method, p.targetTypeKey)?.label ?? p.targetTypeKey}) du ${formatDateFr(localDay(p.createdAt))}`,
          inAgenda: false,
        })),
    },
  ];

  const prev = previousMeeting(method, meeting, input.items, input.meetingHours);
  if (prev) {
    const prevDate = meetingDate(method, prev)!;
    const producedIds = new Set(input.links.filter((l) => (l.kind === 'produced_by' || l.kind === DECIDED_IN) && l.toId === prev.id).map((l) => l.fromId));
    const produced = others.filter((i) => producedIds.has(i.id));
    const shown = new Set([...overdue, ...dueSoon, ...remaining, ...decisions, ...produced].map((i) => i.id));
    const since = others.filter((i) => !shown.has(i.id) && localDay(i.createdAt) >= prevDate);
    sections.push(
      { key: 'previous_outputs', title: `Suites de la réunion précédente (${prev.ref})`, entries: produced.map(entry) },
      { key: 'since_previous', title: `Autres éléments créés depuis le ${formatDateFr(prevDate)}`, entries: since.map(entry) },
    );
  }

  return {
    referenceDate: ref,
    previousMeeting: prev ? { id: prev.id, ref: prev.ref, title: prev.title, date: meetingDate(method, prev) } : null,
    sections,
  };
}
