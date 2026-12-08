/**
 * Données de l'onglet « Communications » : contexte réel du projet (cockpit, risques, compte rendu publié, auteur).
 *
 * MANDAT-AUTONOMIE, tranche l3-1 (L3.8-a, L3.8-b, L3.8-g ; D-288) : « Préparer le rapport » d'un point choisi (onglet « Points
 * d'avancement ») ouvre cet onglet sur **ce** point (tranche l3-1b : paramètre d'ouverture `ctx.opening`, `features/types.ts`,
 * gardé par la page projet avec l'onglet affiché). Tant que l'onglet reste ouvert, les variables du rapport
 * viennent de ce point seul (`report.get` : valeurs figées réduites au lecteur, `pointCommunicationContext`, le même chemin que
 * les exports) : rien du jour, rien d'un autre point. Point disparu ou illisible : parties « à compléter », jamais le dernier point
 * à sa place. Sans choix, l'onglet garde son comportement : valeurs du jour et dernier point (`report.latest`).
 *
 * MANDAT-AUTONOMIE, tranche l3-5 (D-291 Q26, D-290 Q13) : l'avancement du jour ne compte pas les éditions diffusées hors de la méthode ;
 * sur un point choisi, les retards gardent le nom de leur responsable : la relance de ce responsable est proposée.
 */
import { useMemo } from 'react';
import { buildCommunicationContext, type CommunicationContext, type ContextMinutes, type ContextRisk } from '../../../core/communications';
import type { ReportContextValues, ReportFrozen, ReportSnapshotItem } from '../../../core/contracts/api/reports';
import { computeCockpit } from '../../../core/domain/cockpit';
import { frozenCockpit, pointCommunicationContext } from '../../../core/reports';
import { editionIdsOf, editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { toIsoDate } from '../../../core/domain/dates';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { callIfAllowed, decisionFor, permissionFor, readProjectRights } from '../../components/permissions';
import type { ProjectContext } from '../types';

const isMeetingNotice = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'meeting' || x.entityKind.startsWith('meeting_') || x.entityKind === 'item');

/** Point repris par l'onglet : valeurs de rapport de ce point et ses valeurs figées (réduites au lecteur), ou point introuvable. */
export interface ChosenPoint {
  reportDate: string | null;
  context: ReportContextValues | null;
  frozen: ReportFrozen | null;
  snapshot: readonly ReportSnapshotItem[];
}

/**
 * Tranche l3-1b : texte à sélectionner à l'ouverture sur un point choisi — la copie du projet du standard « rapport_comite » qui fait
 * foi (`reportStandardCopy`, règle commune avec les exports Word et PDF du point, src/core/communications/library.ts) ; aucune :
 * l'onglet propose « Ajouter ce standard », déjà réglé sur ce standard.
 */
export { REPORT_STANDARD_KEY, reportStandardCopy } from '../../../core/communications';

/** Point vide : parties « à compléter » (point disparu, illisible ou en cours de lecture), jamais le dernier point à sa place. */
const EMPTY_POINT: ChosenPoint = { reportDate: null, context: null, frozen: null, snapshot: [] };

/**
 * Point choisi lu par `report.get` (sections décidées par le serveur, droit lu sans trace) : `found` faux si le point a disparu, est
 * illisible pour ce compte ou appartient à un autre projet ; jamais de repli sur `report.latest`.
 */
export async function loadChosenPoint(projectId: string, reportId: string): Promise<{ reportId: string; found: boolean; point: ChosenPoint }> {
  try {
    const r = await callIfAllowed('report.get', { id: reportId }, projectId);
    if (r && r.projectId === projectId && r.id === reportId) {
      return { reportId, found: true, point: { reportDate: r.reportDate, context: r.context ?? null, frozen: r.frozen ?? null, snapshot: r.snapshot } };
    }
  } catch {
    /* point disparu ou illisible : ci-dessous */
  }
  return { reportId, found: false, point: EMPTY_POINT };
}

/** État du point choisi pour l'onglet : `loading` tant que ce point-là n'est pas lu (le point vide sert alors). */
export interface ChosenPointState {
  reportId: string;
  loading: boolean;
  found: boolean;
  point: ChosenPoint;
}

/**
 * Point choisi de l'onglet ouvert par « Préparer le rapport » (`ctx.opening.reportId`), relu à chaque écriture d'un point ou d'un
 * élément du projet (point supprimé pendant la préparation : `found` faux). Onglet ouvert directement : `null`.
 */
export function useChosenPoint(ctx: ProjectContext): ChosenPointState | null {
  const projectId = ctx.project.id;
  const reportId = ctx.opening?.reportId ?? null;
  const q = useQuery(
    async () => (reportId ? loadChosenPoint(projectId, reportId) : null),
    [projectId, reportId],
    (n) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'item')),
  );
  if (!reportId) return null;
  // Réponse d'un autre point (lecture précédente encore affichée) : ignorée.
  const data = q.data && q.data.reportId === reportId ? q.data : null;
  return data ? { reportId, loading: false, found: data.found, point: data.point } : { reportId, loading: true, found: false, point: EMPTY_POINT };
}

/** Le compte courant peut-il modifier les communications du projet ? `null` : pas encore lu ; lecture en échec : oui (le noyau décide à l'appel). */
export function useCanWrite(project: { id: string; copy?: true }): boolean | null {
  const q = useQuery(
    async () => {
      const can = await (await readProjectRights(['communications.create'])).forProject(project.id, project.copy === true);
      return { write: can('communications.create') };
    },
    [project.id, project.copy],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  if (q.error && !q.data) return true;
  return q.data?.write ?? null;
}

export interface PublishedMeeting {
  id: string;
  title: string;
  date: string | null;
  version: number;
}

export interface ContextNeeds {
  risks: boolean;
  minutes: boolean;
}

/**
 * Contexte de la communication en cours : cockpit du projet (règle unique des retards), nom de l'auteur, et, seulement si
 * le modèle les utilise, les risques ouverts et le compte rendu publié de la réunion choisie.
 */
export function useCommunicationContext(
  ctx: ProjectContext,
  needs: ContextNeeds,
  choice: { assignee: string | null; meetingId: string | null },
  /** Point choisi (`useChosenPoint`), lu une fois par l'onglet ; `null` ou absent : onglet ouvert directement. */
  chosen: ChosenPointState | null = null,
) {
  const today = toIsoDate(new Date());
  const profile = useQuery(() => call('profile.get'), []);
  const projectId = ctx.project.id;
  // Jours de travail (CAL-e) : « N jours de travail de retard » compte avec les jours de la personne responsable, sinon de l'équipe. Droit lu, puis lecture
  // sous le compte décidé (D-121). Non lus : `null`, le retard reste en jours du calendrier.
  const workdays = useQuery(
    async (): Promise<{ calendars: WorkcalCalendars | null }> => {
      try {
        const d = await decisionFor('workcal.get');
        return { calendars: d.permission === 'yes' ? await loadCalendarsFor(d.account, projectId) : null };
      } catch {
        return { calendars: null };
      }
    },
    [projectId],
    (n) => n.some((x) => x.action.startsWith('workcal.')),
  );

  const risks = useQuery(
    async (): Promise<ContextRisk[] | null> => {
      if (!needs.risks) return null;
      try {
        const reg = await call('risks.register', { projectId, scope: 'open' });
        if (!reg.configured) return null;
        return reg.rows.map((r) => ({ ref: r.ref, title: r.title, level: r.level?.label ?? null, score: r.score }));
      } catch {
        return null;
      }
    },
    [projectId, needs.risks],
    (n) => n.some((x) => x.entityKind === 'item'),
  );

  const meetings = useQuery(
    async (): Promise<PublishedMeeting[]> => {
      if (!needs.minutes) return [];
      try {
        const list = await call('meetings.list', { projectId });
        return list
          .filter((m) => m.minutesVersion !== null)
          .map((m) => ({ id: m.item.id, title: m.item.title, date: m.date, version: m.minutesVersion! }))
          .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
      } catch {
        return [];
      }
    },
    [projectId, needs.minutes],
    isMeetingNotice,
  );
  const published = meetings.data ?? [];
  const meetingId = choice.meetingId && published.some((m) => m.id === choice.meetingId) ? choice.meetingId : (published[0]?.id ?? null);

  const detail = useQuery(
    async (): Promise<ContextMinutes | null> => {
      if (!needs.minutes || !meetingId) return null;
      const d = await call('meetings.get', { meetingId });
      const last = [...d.minutesVersions].sort((a, b) => b.version - a.version)[0];
      return last ? { meetingTitle: d.meeting.title, version: last.version, publishedAt: last.publishedAt, sections: last.sections.map((s) => ({ title: s.title, body: s.body })) } : null;
    },
    [meetingId, needs.minutes],
    isMeetingNotice,
  );

  // BAO-7 (D-259) : dernier point d'avancement et ses valeurs, calculées par le serveur pour les sections que le compte lit
  // (droits lus sans trace) ; aucun point ou lecture non permise : `null`, les variables du rapport restent « à compléter ».
  // Tranche l3-1 (L3.8-a) : point choisi par « Préparer le rapport » : `report.get` de ce point seul (`useChosenPoint`, lu par
  // l'onglet) ; introuvable ou illisible : point vide, jamais le dernier point à sa place (aucun appel à `report.latest`).
  const choosing = chosen !== null;
  const report = useQuery(
    async (): Promise<{ latest: ReportContextValues | null }> => {
      if (choosing) return { latest: null };
      try {
        const sections = [
          ...((await permissionFor('baselines.compare', projectId)) === 'yes' ? (['baseline'] as const) : []),
          ...((await permissionFor('finance.budget', projectId)) === 'yes' ? (['budget'] as const) : []),
        ];
        return { latest: (await callIfAllowed('report.latest', { projectId, sections }, projectId))?.context ?? null };
      } catch {
        return { latest: null };
      }
    },
    [projectId, choosing],
    (n) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'item')),
  );
  // Tranche l3-5 (D-291 Q26) : avancement du jour sans les éditions diffusées des points qui ne portent aucun document attendu par la
  // méthode (même règle que le tableau de bord, `editionsOutOfProgress`) ; lecture permise seulement, en échec : rien n'est retiré.
  // Relecture (constat 6) : sur un point choisi, l'avancement vient de ses valeurs figées : rien à lire.
  const editions = useQuery(
    async (): Promise<string[]> => {
      if (choosing) return [];
      try {
        return [...editionIdsOf((await callIfAllowed('report.list', { projectId }, projectId)) ?? [])].sort();
      } catch {
        return [];
      }
    },
    [projectId, choosing],
    (n) => n.some((x) => x.projectId === projectId && x.entityKind === 'report'),
  );
  const editionKey = (editions.data ?? []).join('\n');
  const cockpit = useMemo(
    () => computeCockpit(ctx.method.definition, ctx.items, today, editionsOutOfProgress(ctx.method.definition, ctx.items, editionKey ? editionKey.split('\n') : [])),
    [ctx.method.definition, ctx.items, today, editionKey],
  );
  // Pendant la lecture du point choisi : point vide (« à compléter »), jamais les valeurs du jour à sa place.
  const point: ChosenPoint | null = chosen ? chosen.point : null;

  // Pendant la lecture : le départ (lundi à vendredi) ; lecture refusée ou en échec : les jours du calendrier (`null`).
  const calendars = workdays.data ? workdays.data.calendars : undefined;
  const calendarOf = useMemo(() => (calendars === undefined ? undefined : calendars ? (who: string | null) => calendarFor(who, calendars, { asOf: today }).calendar : null), [calendars, today]);

  const context: CommunicationContext = useMemo(() => {
    const base = {
      calendarOf,
      projectName: ctx.project.name,
      projectCode: ctx.project.code,
      author: profile.data?.name ?? null,
      assignee: choice.assignee,
      minutes: needs.minutes ? (detail.data ?? null) : null,
    };
    // Point choisi : ses valeurs seules (chemin commun avec les exports) ; rien du jour, rien d'un autre point.
    if (point) return pointCommunicationContext({ base, reportDate: point.reportDate ?? today, frozen: point.frozen, snapshot: point.snapshot, report: point.context });
    return buildCommunicationContext({
      ...base,
      phase: ctx.project.currentPhase,
      today,
      cockpit,
      risks: needs.risks ? (risks.data ?? null) : null,
      report: choosing ? null : (report.data?.latest ?? null),
    });
  }, [calendarOf, ctx.project.name, ctx.project.code, ctx.project.currentPhase, today, profile.data, cockpit, choice.assignee, needs.risks, needs.minutes, risks.data, detail.data, report.data, point]);
  // Relance d'un responsable : sur le point choisi, les retards de ce jour-là (avec le nom figé de leur responsable depuis la tranche
  // l3-5 ; aucun pour un point plus ancien) ; sinon ceux du jour.
  const shownCockpit = useMemo(() => (point ? (point.frozen ? { ...cockpit, ...frozenCockpit(point.frozen, point.snapshot) } : { ...cockpit, overdue: [], blocked: [], pendingDecisions: [] }) : cockpit), [point, cockpit]);

  return { context, cockpit: shownCockpit, published, meetingId, minutesLoading: needs.minutes && (meetings.loading || detail.loading) };
}
