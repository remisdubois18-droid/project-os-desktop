/**
 * SCR-S1 : console de séance et saisie rapide — rendu statique (`react-dom/server`, harnais `tests/unit-web/`).
 * Les clics (Précédent / Suivant, minuteur) ne sont pas exécutés ici : pas de DOM dans ce harnais ; seules les
 * fonctions pures et le rendu initial sont vérifiés.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AgendaPoint, MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { ProjectContext } from '../../src/renderer/features/types';

(globalThis as unknown as { window: object }).window = {};

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { SessionConsole, currentIndex, formatElapsed } = await import('../../src/renderer/features/meetings/SessionConsole');
const { SessionPanel } = await import('../../src/renderer/features/meetings/SessionPanel');

const point = (n: number, title: string): AgendaPoint => ({ id: `ag${n}`, meetingId: 'm1', position: n, title, itemId: null, notes: '', uncertain: false, updatedAt: '2026-10-09T09:00:00Z', updatedBy: 'Camille' });
const points = [point(1, 'Budget'), point(2, 'Calendrier'), point(3, 'Divers')];

describe('fonctions pures de la console', () => {
  it('formatElapsed : mm:ss puis h:mm:ss, jamais négatif', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(75)).toBe('1:15');
    expect(formatElapsed(3725)).toBe('1:02:05');
    expect(formatElapsed(-4)).toBe('0:00');
  });
  it('currentIndex : le point retenu, sinon le premier', () => {
    expect(currentIndex(points, 'ag2')).toBe(1);
    expect(currentIndex(points, 'retire')).toBe(0);
    expect(currentIndex(points, null)).toBe(0);
  });
});

describe('SessionConsole', () => {
  const render = (pts: AgendaPoint[]) =>
    renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionConsole, { points: pts, children: (p: AgendaPoint, _i: number, current: boolean) => createElement('li', { key: p.id, hidden: !current, 'data-p': p.title }) })));
  it('affiche le premier point, le suivant et le minuteur à zéro ; Précédent désactivé', () => {
    const html = render(points);
    expect(html).toContain('Point 1 sur 3');
    expect(html).toMatch(/data-console-current[^>]*>Budget</);
    expect(html).toMatch(/data-console-next[^>]*>Suivant : Calendrier</);
    expect(html).toContain('0:00');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Précédent/);
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Suivant/);
  });
  it('tous les points restent montés, un seul est visible', () => {
    const html = render(points);
    expect((html.match(/data-p=/g) ?? []).length).toBe(3);
    expect((html.match(/<li hidden/g) ?? []).length).toBe(2);
  });
  it('un seul point : dernier point, Suivant désactivé ; ordre du jour vide : message', () => {
    expect(render([points[0]!])).toMatch(/Dernier point de l’ordre du jour/);
    expect(render([points[0]!])).toMatch(/<button[^>]*disabled[^>]*>Suivant/);
    expect(render([])).toContain('L’ordre du jour est vide');
  });
});

describe('SessionPanel : console et saisie rapide', () => {
  const meeting = { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Copil', state: 'planifiee', fields: {}, rev: 1, deletedAt: null } as unknown as Item;
  const ctx = { project: { id: 'p1', status: 'active', name: 'P' }, method: { definition: simpleMethod }, items: [], moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined } as unknown as ProjectContext;
  const detail = (editable: boolean, agenda = editable) =>
    ({ meeting, meetingType: { key: 'c', label: 'C', sections: [] }, date: null, category: 'todo', generalNotes: '', editable: { agenda, content: editable }, agenda: points, participants: [], attachments: [], proposals: [], produced: [], minutesDraft: null, minutesVersions: [] }) as unknown as MeetingDetail;
  const html = (editable: boolean, agenda = editable) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionPanel, { detail: detail(editable, agenda), ctx })));
  it('propose « Saisir un élément… » pour le point courant et pour les notes générales', () => {
    const h = html(true);
    expect(h).toContain('data-console');
    expect(h).toContain('aria-label="Saisir un élément depuis « Budget »"');
    expect(h).toContain('aria-label="Saisir un élément depuis les notes générales"');
  });
  it('lecture seule : aucune saisie d’objet', () => {
    expect(html(false)).not.toContain('Saisir un élément');
  });
  it('ordre du jour figé (réunion tenue) mais notes modifiables : pas de saisie d’objet, les notes restent éditables', () => {
    const h = html(true, false);
    expect(h).not.toContain('Saisir un élément');
    expect(h).toContain('Proposer une action, une décision ou un risque depuis « Budget »');
  });
});
