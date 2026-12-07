/**
 * Données de l'onglet « Communications » : contexte réel du projet (cockpit, risques, compte rendu publié, auteur).
 *
 * MANDAT-AUTONOMIE, tranche l3-1 (L3.8-a, L3.8-b, L3.8-g ; D-288) : « Préparer le rapport » d'un point choisi (onglet « Points
 * d'avancement ») ouvre cet onglet sur **ce** point (`prepareReportOf`). Tant que l'onglet reste ouvert, les variables du rapport
 * viennent de ce point seul (`report.get` : valeurs figées réduites au lecteur, `pointCommunicationContext`, le même chemin que
 * les exports) : rien du jour, rien d'un autre point. Point disparu ou illisible : parties « à compléter », jamais le dernier point
 * à sa place. Sans choix, l'onglet garde son comportement : valeurs du jour et dernier point (`report.latest`).
 */
import { useEffect, useMemo } from 'react';
import { buildCommunicationContext, type CommunicationContext, type ContextMinutes, type ContextRisk } from '../../../core/communications';
import type { ReportContextValues, ReportFrozen, ReportSnapshotItem } from '../../../core/contracts/api/reports';
import { computeCockpit } from '../../../core/domain/cockpit';
import { frozenCockpit, pointCommunicationContext } from '../../../core/reports';
import { toIsoDate } from '../../../core/domain/dates';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { callIfAllowed, decisionFor, permissionFor, readProjectRights } from '../../components/permissions';
import type { ProjectContext } from '../types';

const isMeetingNotice = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'meeting' || x.entityKind.startsWith('meeting_') || x.entityKind === 'item');

/*
 * Point choisi par « Préparer le rapport » (tranche l3-1, L3.8-a). Passage par ce module, sans paramètre de `showTab` : la page
 * projet et l'onglet ne sont pas dans la tranche (voir la note de livraison). Le choix vaut pour l'onglet « Communications »
 * ouvert juste après (30 secondes au plus pour l'ouvrir), tant qu'il reste ouvert ; il est oublié à sa fermeture.
 */
const CHOICE_DELAY_MS = 30_000;
const choices = new Map<string, { reportId: string; at: number; attached: boolean }>();
const openTabs = new Map<string, number>();

/** Prépare le rapport du point `reportId` : l'onglet « Communications » ouvert ensuite reprend ce point (et seulement lui). */
export function prepareReportOf(projectId: string, reportId: string): void {
  choices.set(projectId, { reportId, at: Date.now(), attached: false });
}

/** Point choisi pour ce projet, ou `null` : aucun, ou choix trop ancien jamais repris par un onglet ouvert. */
export function chosenReportOf(projectId: string): string | null {
  const c = choices.get(projectId);
  if (!c) return null;
  if (!c.attached && Date.now() - c.at > CHOICE_DELAY_MS) {
    choices.delete(projectId);
    return null;
  }
  return c.reportId;
}

/** Ouverture et fermeture de l'onglet (appelée une fois par l'onglet, par `useCanWrite`) : le choix vit avec l'onglet ouvert. */
function useChoiceLifetime(projectId: string): void {
  useEffect(() => {
    if (chosenReportOf(projectId) !== null) choices.get(projectId)!.attached = true;
    openTabs.set(projectId, (openTabs.get(projectId) ?? 0) + 1);
    return () => {
      openTabs.set(projectId, (openTabs.get(projectId) ?? 1) - 1);
      // Après coup : un démontage suivi d'un remontage immédiat (mode strict de React) ne perd pas le choix.
      setTimeout(() => {
        if ((openTabs.get(projectId) ?? 0) <= 0) choices.delete(projectId);
      }, 0);
    };
  }, [projectId]);
}

/** Point repris par l'onglet : valeurs de rapport de ce point et ses valeurs figées (réduites au lecteur), ou point introuvable. */
interface ChosenPoint {
  reportDate: string | null;
  context: ReportContextValues | null;
  frozen: ReportFrozen | null;
  snapshot: readonly ReportSnapshotItem[];
}

/** Le compte courant peut-il modifier les communications du projet ? `null` : pas encore lu ; lecture en échec : oui (le noyau décide à l'appel). */
export function useCanWrite(project: { id: string; copy?: true }): boolean | null {
  useChoiceLifetime(project.id);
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
export function useCommunicationContext(ctx: ProjectContext, needs: ContextNeeds, choice: { assignee: string | null; meetingId: string | null }) {
  const today = toIsoDate(new Date());
  const cockpit = useMemo(() => computeCockpit(ctx.method.definition, ctx.items, today), [ctx.method.definition, ctx.items, today]);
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
  // Tranche l3-1 (L3.8-a) : point choisi par « Préparer le rapport » : `report.get` de ce point seul (sections décidées par le
  // serveur) ; introuvable ou illisible : point vide, jamais le dernier point à sa place.
  const chosen = chosenReportOf(projectId);
  const report = useQuery(
    async (): Promise<{ latest: ReportContextValues | null; point: ChosenPoint | null }> => {
      if (chosen) {
        try {
          const r = await callIfAllowed('report.get', { id: chosen }, projectId);
          if (r && r.projectId === projectId) return { latest: null, point: { reportDate: r.reportDate, context: r.context ?? null, frozen: r.frozen ?? null, snapshot: r.snapshot } };
        } catch {
          /* point disparu ou illisible : ci-dessous */
        }
        return { latest: null, point: { reportDate: null, context: null, frozen: null, snapshot: [] } };
      }
      try {
        const sections = [
          ...((await permissionFor('baselines.compare', projectId)) === 'yes' ? (['baseline'] as const) : []),
          ...((await permissionFor('finance.budget', projectId)) === 'yes' ? (['budget'] as const) : []),
        ];
        return { latest: (await callIfAllowed('report.latest', { projectId, sections }, projectId))?.context ?? null, point: null };
      } catch {
        return { latest: null, point: null };
      }
    },
    [projectId, chosen],
    (n) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'item')),
  );
  // Pendant la lecture du point choisi : point vide (« à compléter »), jamais les valeurs du jour à sa place.
  const point: ChosenPoint | null = chosen ? (report.data?.point ?? { reportDate: null, context: null, frozen: null, snapshot: [] }) : null;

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
      report: report.data?.latest ?? null,
    });
  }, [calendarOf, ctx.project.name, ctx.project.code, ctx.project.currentPhase, today, profile.data, cockpit, choice.assignee, needs.risks, needs.minutes, risks.data, detail.data, report.data, point]);
  // Relance d'un responsable : sur le point choisi, les retards de ce jour-là (sans nom gardé) ; sinon ceux du jour.
  const shownCockpit = useMemo(() => (point ? (point.frozen ? { ...cockpit, ...frozenCockpit(point.frozen, point.snapshot) } : { ...cockpit, overdue: [], blocked: [], pendingDecisions: [] }) : cockpit), [point, cockpit]);

  return { context, cockpit: shownCockpit, published, meetingId, minutesLoading: needs.minutes && (meetings.loading || detail.loading) };
}
