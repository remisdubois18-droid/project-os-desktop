/**
 * CORR-RESTES-V36 : (UC-30) le panneau de séance transmet l'identifiant de la réunion à la console, qui propose alors
 * « Projeter » même sans point à l'ordre du jour ; (UC-22) projet clôturé : la phrase « lecture seule » et la règle de grisage.
 * Rendus par `react-dom/server`, sans module du service.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { ProjectContext } from '../../src/renderer/features/types';

(globalThis as unknown as { window: object }).window = {};

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { SessionPanel } = await import('../../src/renderer/features/meetings/SessionPanel');
const { ReadOnlyNote, projectReadOnly } = await import('../../src/renderer/features/recordings/RecordingsPage');

describe('UC-30 — SessionPanel transmet la réunion à SessionConsole', () => {
  const meeting = { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Copil', state: 'planifiee', fields: {}, rev: 1, deletedAt: null } as unknown as Item;
  const ctx = { project: { id: 'p1', status: 'active', name: 'P' }, method: { definition: simpleMethod }, items: [], moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined } as unknown as ProjectContext;
  const detail = { meeting, meetingType: { key: 'c', label: 'C', sections: [] }, date: null, category: 'todo', generalNotes: '', editable: { agenda: true, content: true }, agenda: [], participants: [], attachments: [], proposals: [], produced: [], minutesDraft: null, minutesVersions: [] } as unknown as MeetingDetail;
  it('réunion sans point à l’ordre du jour : « Projeter » est proposé', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionPanel, { detail, ctx })));
    expect(html).toContain('L’ordre du jour est vide');
    expect(html).toContain('data-public-start');
    expect(html).toContain('Projeter');
  });
});

describe('UC-22 — enregistrements d’un projet clôturé', () => {
  it('seul un projet actif laisse les boutons actifs ; l’état inconnu ne grise pas', () => {
    expect(projectReadOnly('active')).toBe(false);
    expect(projectReadOnly(undefined)).toBe(false);
    expect(projectReadOnly('closed')).toBe(true);
    expect(projectReadOnly('archived')).toBe(true);
  });
  it('la phrase affichée est « Projet clôturé : lecture seule. »', () => {
    expect(renderToStaticMarkup(createElement(ReadOnlyNote))).toContain('Projet clôturé : lecture seule.');
  });
});
