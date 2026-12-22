/**
 * Lectures de l'onglet « RAID » (BAO-11), sans JSX.
 */
import type { RiskLevelRef, RiskRegister, RiskRow } from '../../../core/contracts/api/risks';
import type { Link } from '../../../core/contracts/entities';
import type { DependencyOverview } from '../../../core/contracts/api/portfolio';
import { toIsoDate } from '../../../core/domain/dates';
import { DECIDED_IN } from '../../../core/raid/decisions';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { calendarFor, type ResolvedCalendar } from '../../../core/domain/workcal-resolve';
import type { CalendarOfPerson } from '../../../core/reminders/compute';
import { call } from '../../api/client';
import { loadCalendarsFor } from '../../api/workcal';

/**
 * Registre des risques (règle unique `risks.register`, tous les états) : cotation, niveau, matrice et colonnes de traitement de la
 * section « Risques » du RAID, qui remplace l'ancien onglet « Risques » (audit US-020).
 * `typeKey` : type de risque choisi quand la méthode en a plusieurs (sinon le premier).
 */
export type RiskLevels =
  | { status: 'unconfigured'; explanation: string; issues: string[] }
  | {
      status: 'ready';
      register: RiskRegister;
      rows: Map<string, RiskRow>;
      levels: Map<string, RiskLevelRef | null>;
      scores: Map<string, number | null>;
      scoreLabel: string;
    };

export async function loadRiskLevels(projectId: string, typeKey?: string): Promise<RiskLevels> {
  const reg = await call('risks.register', { projectId, scope: 'all', ...(typeKey ? { typeKey } : {}) });
  if (!reg.configured) return { status: 'unconfigured', explanation: reg.explanations[0] ?? '', issues: reg.issues.map((i) => i.message) };
  // La liste de la section montre tous les types de risque : chaque ligne garde la cotation de son propre type (un registre par type) ;
  // la matrice, elle, ne montre que le type choisi (`register`).
  const others = await Promise.all(
    reg.types.filter((t) => t.typeKey !== reg.typeKey).map((t) => call('risks.register', { projectId, scope: 'all', typeKey: t.typeKey })),
  );
  const allRows = [...reg.rows, ...others.flatMap((o) => (o.configured ? o.rows : []))];
  return {
    status: 'ready',
    register: reg,
    rows: new Map(allRows.map((r) => [r.id, r])),
    levels: new Map(allRows.map((r) => [r.id, r.level])),
    scores: new Map(allRows.map((r) => [r.id, r.score])),
    scoreLabel: reg.scoreLabel,
  };
}

/* ------------------------------------------------------------------ Étape 2 : revues des risques */

/** Jour local du poste (date civile), même source que les autres écrans ; jamais lu dans `src/core/**`. */
export const raidToday = (): string => toIsoDate(new Date());

/** Millisecondes jusqu'au prochain minuit local : l'onglet relit « aujourd'hui » à ce moment (onglet laissé ouvert). */
export function msUntilMidnight(now: Date): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

export interface ReviewCalendar {
  calOf: CalendarOfPerson;
  originOf: (assignee: string | null) => 'person' | 'team';
}

/**
 * Calendrier des revues, le même que les rappels : celui de la personne en charge, sinon celui de
 * l'équipe (`calendarFor`, origine gardée pour la mention). Lecture pour ce projet.
 * `null` : aucun calendrier lu (échec, copie illisible).
 */
export async function loadReviewCalendar(projectId: string, today: string): Promise<ReviewCalendar | null> {
  try {
    const cals = await loadCalendarsFor(projectId);
    const memo = new Map<string, ResolvedCalendar>();
    const resolved = (who: string | null) => {
      const key = who ?? '';
      let r = memo.get(key);
      if (!r) memo.set(key, (r = calendarFor(who, cals, { asOf: today })));
      return r;
    };
    return { calOf: (who) => resolved(who).calendar, originOf: (who) => (who && resolved(who).person ? 'person' : 'team') };
  } catch {
    return null;
  }
}

/** « Marquer revu » : une seule écriture ordinaire de l'élément (`items.update`, avec sa révision). */
export async function markReviewed(item: { id: string; rev: number }, fields: Record<string, string>): Promise<void> {
  await call('items.update', { id: item.id, rev: item.rev, fields });
}

/* ------------------------------------------------------------------ Étape 3 : décisions et réunions */

/** Liens « décision prise en réunion » du projet, lus par `call`. */
export async function loadDecisionLinks(projectId: string): Promise<Link[]> {
  return call('links.list', { projectId, kind: DECIDED_IN });
}

/** Lier une décision à une réunion du projet : `links.create`, genre `decided_in` (règle existante des liens). */
export async function linkMeeting(projectId: string, decisionId: string, meetingId: string): Promise<Link> {
  return call('links.create', { projectId, fromId: decisionId, toId: meetingId, kind: DECIDED_IN });
}

/** Délier : `links.delete` du lien `decided_in`. */
export async function unlinkMeeting(linkId: string): Promise<void> {
  await call('links.delete', { id: linkId });
}

/* ------------------------------------------------------------------ Mandat D-288, X-Q : chaînes du risque */

/** Liens `relates` du projet, pour la colonne « Traitement ». */
export async function loadTreatments(projectId: string): Promise<Link[]> {
  return call('links.list', { projectId, kind: CHAIN_LINK_KIND });
}

/* ------------------------------------------------------------------ Audit US-035 : dépendances dans le RAID */

/**
 * Dépendances du projet, par la règle unique `portfolio.dependencies` (conflits compris), lue par `call`.
 */
export async function loadDependencies(projectId: string, today: string): Promise<DependencyOverview> {
  return call('portfolio.dependencies', { today, projectId });
}
