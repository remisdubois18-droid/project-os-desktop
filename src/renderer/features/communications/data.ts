/** Données de l'onglet « Communications » : contexte réel du projet (cockpit, risques, compte rendu publié, auteur). */
import { useMemo } from 'react';
import { buildCommunicationContext, type CommunicationContext, type ContextMinutes, type ContextRisk } from '../../../core/communications';
import { computeCockpit } from '../../../core/domain/cockpit';
import { toIsoDate } from '../../../core/domain/dates';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { callIfAllowed, decisionFor, permissionFor, readProjectRights } from '../../components/permissions';
import type { ProjectContext } from '../types';

const isMeetingNotice = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'meeting' || x.entityKind.startsWith('meeting_') || x.entityKind === 'item');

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
  const report = useQuery(
    async () => {
      try {
        const sections = [
          ...((await permissionFor('baselines.compare', projectId)) === 'yes' ? (['baseline'] as const) : []),
          ...((await permissionFor('finance.budget', projectId)) === 'yes' ? (['budget'] as const) : []),
        ];
        return (await callIfAllowed('report.latest', { projectId, sections }, projectId))?.context ?? null;
      } catch {
        return null;
      }
    },
    [projectId],
    (n) => n.some((x) => x.projectId === projectId && (x.entityKind === 'report' || x.entityKind === 'item')),
  );

  // Pendant la lecture : le départ (lundi à vendredi) ; lecture refusée ou en échec : les jours du calendrier (`null`).
  const calendars = workdays.data ? workdays.data.calendars : undefined;
  const calendarOf = useMemo(() => (calendars === undefined ? undefined : calendars ? (who: string | null) => calendarFor(who, calendars, { asOf: today }).calendar : null), [calendars, today]);

  const context: CommunicationContext = useMemo(
    () =>
      buildCommunicationContext({
        calendarOf,
        projectName: ctx.project.name,
        projectCode: ctx.project.code,
        phase: ctx.project.currentPhase,
        today,
        author: profile.data?.name ?? null,
        cockpit,
        assignee: choice.assignee,
        risks: needs.risks ? (risks.data ?? null) : null,
        minutes: needs.minutes ? (detail.data ?? null) : null,
        report: report.data ?? null,
      }),
    [calendarOf, ctx.project.name, ctx.project.code, ctx.project.currentPhase, today, profile.data, cockpit, choice.assignee, needs.risks, needs.minutes, risks.data, detail.data, report.data],
  );

  return { context, cockpit, published, meetingId, minutesLoading: needs.minutes && (meetings.loading || detail.loading) };
}
