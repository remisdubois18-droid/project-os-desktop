/**
 * Réunions et automatismes d'un modèle de projet (D-994, D-995) : lus dans le projet d'origine, puis écrits dans le projet neuf par les opérations
 * ordinaires, dans le même lot que le reste. Sans React, avec `call` injecté.
 */
import type { FlowsState, FlowSpec } from '../../../../core/contracts/api/flows';
import type { MeetingDetail, MeetingSummary } from '../../../../core/contracts/api/meetings';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findType, typesWithTrait } from '../../../../core/domain/method-model';
import { SERIES_MAX } from '../../../../core/meetings/recurrence';
import { PROJECT_TEMPLATE_MEETINGS_MAX, type PlannedFlow, type PlannedMeeting, type SourceMeeting } from '../../../../core/project-templates';
import type { CopyCall } from '../views/card-copy-run';
import { createWithPeople } from '../project-copy/project-copy-people';
import type { ProjectCopyOptions, ProjectCopyResult, ProjectCopyStage } from '../project-copy/project-copy-run';

export interface TemplateExtrasSource {
  meetings: SourceMeeting[];
  flows: { name: string; spec: FlowSpec; enabled: boolean }[];
}

/** Réunions à garder : les annulées n'y sont pas, une série n'y est qu'une fois. Un automatisme illisible ou qui n'agit plus n'est pas repris. */
export async function readExtras(call: CopyCall, projectId: string, def: MethodDefinition): Promise<TemplateExtrasSource> {
  const { flows } = (await call('flow.list', { projectId })) as FlowsState;
  const kept = flows.flatMap((f) => (f.spec === null || f.problem !== null ? [] : [{ name: f.name, spec: f.spec, enabled: f.enabled }]));
  if (typesWithTrait(def, 'meeting').length === 0) return { meetings: [], flows: kept };
  const all = ((await call('meetings.list', { projectId })) as MeetingSummary[])
    .filter((m) => m.item.deletedAt === null && m.category !== 'cancelled')
    .sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
  const seen = new Set<string>();
  const first = all.filter((m) => !m.seriesId || (!seen.has(m.seriesId) && seen.add(m.seriesId)));
  const meetings: SourceMeeting[] = [];
  // Une de plus que la limite suffit pour la dire.
  for (const m of first.slice(0, PROJECT_TEMPLATE_MEETINGS_MAX + 1)) {
    const d = (await call('meetings.get', { meetingId: m.item.id })) as MeetingDetail;
    const count = Math.min(all.filter((x) => m.seriesId && x.seriesId === m.seriesId).length, SERIES_MAX);
    meetings.push({
      item: d.meeting,
      meetingType: d.meetingType.key,
      date: d.date,
      hours: d.hours ?? null,
      modality: d.modality ?? null,
      repeat: d.series && count > 1 ? { unit: d.series.unit, interval: d.series.interval, count } : null,
      participants: d.participants,
      // Un point sur un élément du projet, ou repris d'une séance passée, n'a de sens que là-bas.
      agenda: d.agenda.filter((p) => p.itemId === null && !p.carriedFrom && p.title.trim() !== ''),
    });
  }
  return { meetings, flows: kept };
}

class Stop extends Error {}

/** Écrit une suite à la fin d'une création complète ; un échec ou un arrêt la rend incomplète, et le lot l'annule. */
async function finish(r: ProjectCopyResult, stage: ProjectCopyStage, options: ProjectCopyOptions, write: (projectId: string, check: () => void) => Promise<void>): Promise<ProjectCopyResult> {
  if (!r.complete || !r.project) return r;
  options.onProgress?.({ stage, itemsDone: r.itemsDone, itemsTotal: r.itemsTotal });
  try {
    await write(r.project.id, () => {
      if (options.shouldStop?.()) throw new Stop();
    });
    return r;
  } catch (e) {
    if (e instanceof Stop) return { ...r, complete: false, stopped: true };
    const err = e as { message?: string; code?: string };
    return { ...r, complete: false, failure: { stage, message: err.message ?? 'Échec inattendu.', code: err.code ?? null } };
  }
}

/** Deux rôles peuvent mener à la même personne sous deux écritures : le second nom est refusé, elle est déjà inscrite. */
async function addParticipant(call: CopyCall, meetingId: string, p: PlannedMeeting['participants'][number]): Promise<void> {
  try {
    await call('meetings.addParticipant', { meetingId, name: p.name, ...(p.role ? { role: p.role } : {}) });
  } catch (e) {
    if ((e as { code?: string }).code !== 'CONFLICT') throw e;
  }
}

export async function writeMeetings(call: CopyCall, result: ProjectCopyResult, planned: readonly PlannedMeeting[], def: MethodDefinition, options: ProjectCopyOptions): Promise<ProjectCopyResult> {
  if (planned.length === 0) return result;
  const leftOut = [...result.peopleLeftOut];
  let done = 0;
  const r = await finish(result, 'meetings', options, async (projectId, check) => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const m of planned) {
      check();
      const { methodElement } = m;
      // Créée comme un élément : l'ordre du jour du modèle remplace celui du type de réunion, au lieu de s'y ajouter.
      const { id: meetingId } = (await createWithPeople(call, 'items.create', { projectId, typeKey: m.typeKey, title: m.title, fields: m.fields, phase: m.phase, ...(methodElement !== undefined ? { methodElement } : {}) }, findType(def, m.typeKey)?.fields ?? [], m.title, leftOut)) as Item;
      await call('meetings.setMeetingType', { meetingId, meetingType: m.meetingType });
      if (m.hours || m.modality) await call('meetings.setAccess', { meetingId, ...(m.modality ? { modality: m.modality } : {}), ...(m.hours ? { hours: { ...m.hours, timeZone } } : {}) });
      for (const p of m.participants) await addParticipant(call, meetingId, p);
      for (const p of m.agenda) await call('meetings.addAgendaPoint', { meetingId, ...p });
      done += 1;
      // La série se crée une fois la première complète : elle en reprend les heures, les participants et l'ordre du jour.
      if (m.repeat) done += ((await call('meetings.repeat', { meetingId, repeat: m.repeat })) as { created: number }).created;
    }
  });
  return { ...r, peopleLeftOut: leftOut, meetingsDone: done };
}

export async function writeFlows(call: CopyCall, result: ProjectCopyResult, planned: readonly PlannedFlow[], options: ProjectCopyOptions): Promise<ProjectCopyResult> {
  if (planned.length === 0) return result;
  const r = await finish(result, 'flows', options, async (projectId, check) => {
    for (const f of planned) {
      check();
      await call('flow.save', { projectId, ...f });
    }
  });
  return { ...r, flowsDone: planned.length };
}
