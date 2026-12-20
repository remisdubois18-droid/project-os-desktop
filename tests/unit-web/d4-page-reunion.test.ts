/**
 * Chantier D4 de l'audit du 18/12/2026 (GES-01, PAR-05, TRV-16, REG-09, D-474) — page d'une réunion, rendu statique :
 * - « Préparation » sans chiffre, « Pendant la réunion » (le mot « Tenue » reste celui de l'état) ;
 * - « Clore la réunion » dans l'en-tête dès le jour de la réunion, pas avant ;
 * - aucun bouton bleu dans la réunion (celui de la page Réunions est « Planifier une réunion », D-434) ;
 * - dossier de préparation replié sous l'ordre du jour, horaire et lien repliés ;
 * - règles pures : réunion à clore, tri « À venir » / « Passées », nombre d'éléments à proposer.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MeetingDetail, MeetingSummary } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import type { ProjectContext } from '../../src/renderer/features/types';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { toIsoDate } from '../../src/core/domain/dates';

vi.mock('../../src/renderer/features/registry', () => ({
  meetingPanels: () => [],
  meetingPreparationPanels: () => [],
}));

(globalThis as unknown as { window: object }).window = {};

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { MeetingContent } = await import('../../src/renderer/features/meetings/MeetingView');
const { meetingClosableToday, meetingToClose } = await import('../../src/renderer/features/meetings/PastMeetingClose');
const { splitMeetings } = await import('../../src/renderer/features/meetings/MeetingsTab');
const { toPropose } = await import('../../src/renderer/features/meetings/PreparationPanel');
const { MINUTES_START_TEXTS } = await import('../../src/renderer/features/meetings/MinutesPanel');

const day = (delta: number) => {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
};
const today = day(0);

const meeting: Item = {
  id: 'm1',
  projectId: 'p1',
  typeKey: 'reunion',
  ref: 'R-1',
  title: 'Comité de pilotage n° 2',
  state: 'planifiee',
  fields: {},
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '2026-10-09T08:00:00Z',
  createdBy: 'Camille',
  updatedAt: '2026-10-09T08:00:00Z',
  updatedBy: 'Camille',
  rev: 1,
  deletedAt: null,
};

const ctx = {
  project: { id: 'p1', status: 'active', name: 'Projet test' },
  method: { definition: simpleMethod },
  items: [],
  moduleData: {},
  openItem: () => undefined,
  createItem: () => undefined,
  showTab: () => undefined,
  showView: () => undefined,
} as unknown as ProjectContext;

function detail(over: Partial<MeetingDetail> = {}): MeetingDetail {
  return {
    meeting,
    meetingType: { key: 'copil', label: 'Comité de pilotage', sections: [] },
    date: today,
    category: 'todo',
    generalNotes: '',
    editable: { agenda: true, content: true },
    agenda: [{ id: 'ag1', meetingId: 'm1', position: 1, title: 'Budget', itemId: null, notes: '', uncertain: false, updatedAt: '2026-10-09T09:00:00Z', updatedBy: 'Camille' }],
    participants: [],
    attachments: [],
    proposals: [],
    produced: [],
    minutesDraft: null,
    minutesVersions: [],
    ...over,
  } as MeetingDetail;
}

const render = (d: MeetingDetail) =>
  renderToStaticMarkup(createElement(ToastProvider, null, createElement(MeetingContent, { detail: d, ctx, types: [d.meetingType], reload: () => undefined })));

describe('D4 — page d’une réunion', () => {
  it('onglets « Préparation » sans chiffre et « Pendant la réunion » ; aucun onglet « Tenue »', () => {
    const html = render(detail());
    expect(html).toContain('>Préparation<');
    expect(html).toContain('>Pendant la réunion<');
    expect(html).not.toMatch(/role="tab"[^>]*>Tenue</);
    expect(html).not.toMatch(/Préparation \(\d+\)/);
  });

  it('« Clore la réunion » proposé dans l’en-tête le jour même et après, pas avant ni sans date', () => {
    expect(render(detail())).toContain('data-testid="meeting-close-gestures"');
    expect(render(detail({ date: day(-3) }))).toContain('data-testid="meeting-close-gestures"');
    expect(render(detail({ date: day(2) }))).not.toContain('meeting-close-gestures');
    expect(render(detail({ date: null }))).not.toContain('meeting-close-gestures');
    expect(render(detail({ category: 'done' }))).not.toContain('meeting-close-gestures');
    expect(render(detail({ editable: { agenda: false, content: false } }))).not.toContain('meeting-close-gestures');
  });

  it('aucun bouton bleu dans la réunion (D-434) ; outils, dossier et horaire repliés', () => {
    const html = render(detail());
    expect(html).not.toContain('btn-primary');
    expect(html).toMatch(/<details class="meetings-prep-dossier"[^>]*>\s*<summary>Reprendre depuis le dossier/);
    expect(html).toMatch(/<details class="meetings-block before-session" data-before-session="true">/);
    // Ni micro ni transcription dans la préparation ; plus de texte de développement.
    expect(html).not.toContain('Tester le micro');
    expect(html).not.toContain('Moteur de transcription');
    expect(html).not.toContain('à vérifier');
  });

  it('réunion tenue : phrase simple, sans « validation explicite »', () => {
    const html = render(detail({ category: 'done', meeting: { ...meeting, state: 'tenue' }, editable: { agenda: false, content: true } }));
    expect(html).toContain('Réunion tenue.');
    expect(html).not.toContain('validation explicite');
    expect(html).toContain('que si vous les acceptez');
  });

  it('textes du compte rendu sans brouillon : « Rédiger le compte rendu »', () => {
    expect(MINUTES_START_TEXTS.write).toBe('Rédiger le compte rendu');
    expect(MINUTES_START_TEXTS.intro).not.toMatch(/générer|brouillon/i);
  });
});

describe('D4 — règles pures', () => {
  it('réunion à clore depuis l’en-tête : aujourd’hui ou avant, encore ouverte', () => {
    expect(meetingClosableToday({ date: today, category: 'todo' }, today)).toBe(true);
    expect(meetingClosableToday({ date: day(-1), category: 'active' }, today)).toBe(true);
    expect(meetingClosableToday({ date: day(1), category: 'todo' }, today)).toBe(false);
    expect(meetingClosableToday({ date: today, category: 'done' }, today)).toBe(false);
    expect(meetingClosableToday({ date: null, category: 'todo' }, today)).toBe(false);
    // La liste « Passées » garde sa règle (D-422) : à partir du lendemain.
    expect(meetingToClose({ date: today, category: 'todo' }, today)).toBe(false);
  });

  it('« Passées » : datées d’avant ou tenues (même aujourd’hui), les plus récentes d’abord ; « À venir » : le reste', () => {
    const m = (id: string, date: string | null, category: MeetingSummary['category']) => ({ id, date, category });
    const list = [m('a', day(-10), 'done'), m('b', day(-2), 'todo'), m('c', today, 'done'), m('d', today, 'todo'), m('e', day(5), 'todo'), m('f', null, 'todo')];
    const { upcoming, past } = splitMeetings(list, today);
    expect(past.map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(upcoming.map((x) => x.id)).toEqual(['d', 'e', 'f']);
  });

  it('dossier de préparation : nombre d’éléments pas encore à l’ordre du jour', () => {
    expect(toPropose({ sections: [{ entries: [{ inAgenda: false }, { inAgenda: true }] }, { entries: [{ inAgenda: false }] }] })).toBe(2);
    expect(toPropose({ sections: [] })).toBe(0);
  });
});
