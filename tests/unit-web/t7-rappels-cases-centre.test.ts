/**
 * T7, étape 11 bis (D-112, D-127) — le groupe « Cases en retard » dans « Cartes du tableau » du centre « Rappels » (rendu statique) :
 * une ligne par carte, référence, titre, projet et « N cases en retard » sans texte de case ; accroches d'essai propres à la
 * section ; « Rien à signaler » seulement s'il n'y a ni carte ni case ; groupes du projet inchangés.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { computeCaseReminders, type CaseCardProject } from '../../src/core/reminders/board-cards';
import type { Reminders } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import { REMINDERS_EMPTY } from '../../src/renderer/features/reminders/reminders-model';

const none: Reminders = { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 }, total: 0 };
const proj: CaseCardProject = {
  id: 'p1', name: 'Tableau perso',
  cards: [{ id: 'c1', ref: 'C-1', title: 'Préparer la réunion', dues: ['2026-10-20', '2026-10-25', '2026-12-01'] }, { id: 'c2', ref: 'C-2', title: 'Payer', dues: ['2026-11-01'] }],
};
const render = (cases: ReturnType<typeof computeCaseReminders>) =>
  renderToStaticMarkup(
    createElement(ReminderPanel, {
      reminders: none, today: '2026-11-03', settings: { available: true, enabled: true, frequency: 'launch' as const, hour: 9, background: false },
      skipped: { projects: 0, failed: 0, phases: 0 }, onOpen: () => undefined, onSettings: () => undefined, settingsError: null, cases,
      board: { groups: [{ key: 'overdue', lines: [] }, { key: 'soon', lines: [] }], counts: { overdue: 0, soon: 0 }, total: 0, skippedDone: 0 },
    }),
  );

describe('groupe « Cases en retard »', () => {
  const html = render(computeCaseReminders([proj], '2026-11-03'));

  it('apparaît dans « Cartes du tableau (2) » avec une ligne par carte', () => {
    expect(html).toContain('Cartes du tableau (2)');
    expect(html).toContain('Cases en retard (2)');
    expect(html).toContain('data-board-group="cases"');
    expect(html).toContain('data-board-ref="C-1"');
    expect(html).toContain('Préparer la réunion');
    expect(html).toContain('2 cases en retard (la plus ancienne : 20 octobre 2026)');
    expect(html).toContain('1 case en retard (la plus ancienne : 1 novembre 2026)');
  });

  it('n’écrit ni data-group ni data-reminder-ref, et ne remplace pas « Rien à signaler » quand il y a une ligne', () => {
    expect(html).not.toContain('data-group=');
    expect(html).not.toContain('data-reminder-ref');
    expect(html).not.toContain(REMINDERS_EMPTY);
  });

  it('sans carte ni case : « Rien à signaler » et aucune section', () => {
    const empty = render(computeCaseReminders([], '2026-11-03'));
    expect(empty).toContain(REMINDERS_EMPTY);
    expect(empty).not.toContain('board-cards-section');
  });
});
