/**
 * Lectures de l'onglet « RAID » (BAO-11), sans JSX : droits lus sans trace (`callIfAllowed`, `permissionFor`), jamais un
 * appel « pour voir » qui inscrirait un refus au Journal.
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
import { callIfAllowed, decisionFor, permissionFor } from '../../components/permissions';

/**
 * Registre des risques (règle unique `risks.register`, tous les états) : cotation, niveau, matrice et colonnes de traitement de la
 * section « Risques » du RAID, qui remplace l'ancien onglet « Risques » (audit US-020). `denied` : droit absent, rien n'a été appelé.
 * `typeKey` : type de risque choisi quand la méthode en a plusieurs (sinon le premier).
 */
export type RiskLevels =
  | { status: 'denied' }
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
  const reg = await callIfAllowed('risks.register', { projectId, scope: 'all', ...(typeKey ? { typeKey } : {}) }, projectId);
  if (reg === null) return { status: 'denied' };
  if (!reg.configured) return { status: 'unconfigured', explanation: reg.explanations[0] ?? '', issues: reg.issues.map((i) => i.message) };
  // La liste de la section montre tous les types de risque : chaque ligne garde la cotation de son propre type (un registre par type) ;
  // la matrice, elle, ne montre que le type choisi (`register`).
  const others = await Promise.all(
    reg.types.filter((t) => t.typeKey !== reg.typeKey).map((t) => callIfAllowed('risks.register', { projectId, scope: 'all', typeKey: t.typeKey }, projectId)),
  );
  const allRows = [...reg.rows, ...others.flatMap((o) => (o?.configured ? o.rows : []))];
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
 * Calendrier des revues, le même que les rappels : celui de la personne en charge si le compte le lit, sinon celui de
 * l'équipe (`calendarFor`, origine gardée pour la mention). Droit lu sans trace (`decisionFor('workcal.get')`), puis
 * lecture sous le compte décidé, pour ce projet. `null` : aucun calendrier lu (refus, échec, copie illisible).
 */
export async function loadReviewCalendar(projectId: string, today: string): Promise<ReviewCalendar | null> {
  try {
    const get = await decisionFor('workcal.get');
    if (get.permission !== 'yes') return null;
    const cals = await loadCalendarsFor(get.account, projectId);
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

/** Droit de créer, modifier ou lier dans le projet : « oui » seulement (« selon l'élément » vaut « non » : aucun bouton, aucun appel pour voir). */
export async function canWrite(method: 'items.create' | 'items.update' | 'items.delete' | 'links.create' | 'links.delete', projectId: string): Promise<boolean> {
  return (await permissionFor(method, projectId)) === 'yes';
}

/** « Marquer revu » : une seule écriture ordinaire de l'élément (`items.update`, avec sa révision). */
export async function markReviewed(item: { id: string; rev: number }, fields: Record<string, string>): Promise<void> {
  await call('items.update', { id: item.id, rev: item.rev, fields });
}

/* ------------------------------------------------------------------ Étape 3 : décisions et réunions */

/** Liens « décision prise en réunion » du projet, lus sans trace (`callIfAllowed`) ; `null` : droit absent, rien appelé. */
export async function loadDecisionLinks(projectId: string): Promise<Link[] | null> {
  return callIfAllowed('links.list', { projectId, kind: DECIDED_IN }, projectId);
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

/** Liens `relates` du projet et droits des gestes de chaîne ; `links: null` : droit de lire les liens absent, rien appelé. */
export interface TreatmentData {
  links: Link[] | null;
  /** « Créer une action de traitement » et « Le risque s’est réalisé » : `items.create` et `links.create` à « oui ». */
  create: boolean;
  /** « Annuler » : de plus `items.delete` et `links.delete` à « oui ». */
  undo: boolean;
}

/**
 * Chargeur de la colonne « Traitement » : liens lus par `callIfAllowed` (sans droit : aucun appel, aucun refus inscrit) ; droits
 * d'écrire lus sans trace par `canWrite`, et seulement si les liens sont lus et si le projet se modifie (`writable`). Aucun geste
 * sans liens lus : l'écran ne montrerait pas ce qu'il vient de relier.
 */
export async function loadTreatments(projectId: string, writable: boolean): Promise<TreatmentData> {
  const links = await callIfAllowed('links.list', { projectId, kind: CHAIN_LINK_KIND }, projectId);
  if (links === null || !writable) return { links, create: false, undo: false };
  const create = (await canWrite('items.create', projectId)) && (await canWrite('links.create', projectId));
  const undo = create && (await canWrite('items.delete', projectId)) && (await canWrite('links.delete', projectId));
  return { links, create, undo };
}

/* ------------------------------------------------------------------ Audit US-035 : dépendances dans le RAID */

/**
 * Dépendances du projet, par la règle unique `portfolio.dependencies` (conflits compris), lue sans trace (`callIfAllowed`) ;
 * `null` : droit absent, rien appelé.
 */
export async function loadDependencies(projectId: string, today: string): Promise<DependencyOverview | null> {
  return callIfAllowed('portfolio.dependencies', { today, projectId }, projectId);
}
