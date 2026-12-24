/**
 * D-535, D-602 — « Rappels » dit au relecteur d'un projet partagé que son visa est attendu : ligne du panneau et nombre du bouton. Le chargeur
 * est joué sur de vrais Espaces de travail par `tests/integration/d535-visas-attendus-rappels.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Reminders } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import { buttonTotal, skippedMessages, totalBreakdown } from '../../src/renderer/features/reminders/reminders-model';

describe('panneau et nombre du bouton', () => {
  const none: Reminders = { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 }, total: 0 };
  const some: Reminders = { ...none, groups: [{ key: 'overdue', lines: [{}, {}] as never }], total: 2 };
  const visa = { projectId: 'p1', projectName: 'Refonte', itemId: 'd1', ref: 'D-1', title: 'Note de cadrage', version: 2, dueOn: null };
  const panel = (visas: object[]) =>
    renderToStaticMarkup(
      createElement(ReminderPanel, {
        reminders: none, today: '2026-12-24', settings: { available: true, enabled: true, frequency: 'daily' as const, hour: 9, background: false }, skipped: { failed: 0, phases: 0 },
        onOpen: () => undefined, onSettings: () => undefined, settingsError: null, visas: visas as never,
      }),
    );

  it('une ligne par visa, avec la version et la date souhaitée ; « Rien à signaler » disparaît', () => {
    const html = panel([visa, { ...visa, itemId: 'd2', ref: 'D-2', dueOn: '2027-01-15' }, { ...visa, itemId: 'd3', ref: 'D-3', dueOn: '2026-12-20' }]);
    expect(html).toContain('Visas attendus de vous (3)');
    expect(html).toContain('<span class="ref">D-1</span>Note de cadrage<span class="reminders-meta">Refonte · version 2</span>');
    expect(html).toContain('Refonte · version 2 · souhaité pour le 15/01/2027');
    expect(html).toContain('Refonte · version 2 · en retard, souhaité pour le 20/12/2026');
    expect(html).not.toContain('Rien à signaler');
    expect(panel([])).toContain('Rien à signaler');
    expect(panel([])).not.toContain('Visas attendus');
  });

  it('comptés dans le nombre du bouton et cités dans sa phrase', () => {
    expect(buttonTotal(some, 1, 2)).toBe(5);
    expect(totalBreakdown(none, 0, 1)).toBe('Le nombre 1 du bouton additionne : 1 visa attendu de vous.');
    expect(totalBreakdown(some, 1, 2)).toBe('Le nombre 5 du bouton additionne : 2 en retard, dans tous vos projets actifs (pas seulement ce qui vous concerne), 2 visas attendus de vous, et 1 rappel demandé pour maintenant.');
    expect(skippedMessages({ failed: 0, phases: 0, visas: 1 })).toEqual(['Les visas attendus de vous dans 1 projet n’ont pas pu être lus.']);
  });
});
