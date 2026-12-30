/**
 * B2 de l'audit du 16/12/2026 (D-370) — rendu statique (le repli « Plus » du menu du projet, UX-N01, est remplacé par les espaces
 * de S6, D-443 : voir s6-espaces-projet.test.ts) :
 * - UX-N02 : dans une réunion ouverte, les trois temps (Avant, Pendant, Après) viennent avant les panneaux des modules,
 *   rangés dans un bloc repliable ouvert par défaut.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { ProjectContext } from '../../src/renderer/features/types';

vi.mock('../../src/renderer/features/registry', () => ({
  openedBy: () => null,
  meetingPanels: () => [{ key: 'essai', order: 10, render: () => createElement('section', { 'data-panneau-essai': '' }, 'PANNEAU-ESSAI') }],
  meetingPreparationPanels: () => [],
}));

(globalThis as unknown as { window: object }).window = {};

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { MeetingContent, MeetingTools } = await import('../../src/renderer/features/meetings/MeetingView');

const meeting: Item = {
  id: 'm1',
  projectId: 'p1',
  typeKey: 'reunion',
  ref: 'R-1',
  title: 'Copil mensuel',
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

const detail = {
  meeting,
  meetingType: { key: 'copil', label: 'Comité de pilotage', sections: [] },
  date: null,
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
} as unknown as MeetingDetail;

describe('UX-N02 — les trois temps de la réunion avant les outils', () => {
  it('onglets et ordre du jour avant les panneaux, rangés dans un bloc repliable — replié hors de la Tenue (NOV-06, audit du 21/12)', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(MeetingContent, { detail, ctx, types: [detail.meetingType], reload: () => undefined })));
    const onglets = html.indexOf('role="tablist"');
    const ordre = html.indexOf('Ordre du jour');
    const panneau = html.indexOf('PANNEAU-ESSAI');
    expect(onglets).toBeGreaterThan(0);
    expect(ordre).toBeGreaterThan(onglets);
    expect(panneau).toBeGreaterThan(ordre);
    expect(html).toMatch(/<details class="meetings-tools">\s*<summary>Enregistrement, transcription, sondages et envois<\/summary>/);
  });
  it('NOV-06 : ouvert dans l’onglet « Tenue » tant que la personne n’a rien choisi', () => {
    const open = renderToStaticMarkup(createElement(MeetingTools, { empty: false, inSession: true, children: 'X' }));
    expect(open).toMatch(/<details class="meetings-tools" open="">/);
    const folded = renderToStaticMarkup(createElement(MeetingTools, { empty: false, children: 'X' }));
    expect(folded).toMatch(/<details class="meetings-tools">/);
  });
});
