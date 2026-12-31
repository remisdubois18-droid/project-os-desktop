/**
 * Intégration de CAL-e (D-163) : la phrase « comptés en jours de travail » du centre de rappels n'est pas affichée quand le compte
 * ne lit pas les jours de travail (la phrase des lectures manquantes dit alors l'inverse : jours du calendrier). Revue g17, s1.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Reminders } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import { WORKDAYS_NOTE, WORKDAYS_UNREAD } from '../../src/renderer/features/reminders/reminders-model';

const empty: Reminders = {
  groups: (['overdue', 'milestones', 'meetings', 'soon', 'decisions', 'modules'] as const).map((key) => ({ key, lines: [] })),
  counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 },
  total: 0,
};

const render = (workdaysUnread: boolean) =>
  renderToStaticMarkup(
    createElement(ReminderPanel, {
      reminders: empty,
      today: '2026-11-05',
      settings: { available: true, enabled: true, frequency: 'launch' as const, hour: 9, background: false, taskHours: false },
      skipped: { failed: 0, phases: 0, ...(workdaysUnread ? { workdaysUnread: true } : {}) },
      onOpen: () => undefined,
      onSettings: () => undefined,
      settingsError: null,
    }),
  );

describe('intégration de CAL-e : phrase des jours de travail', () => {
  it('jours lus : la phrase des jours de travail est affichée', () => {
    expect(render(false)).toContain(WORKDAYS_NOTE);
  });
  it('jours non lus : seule la phrase « jours du calendrier » est affichée, jamais les deux à la fois', () => {
    const html = render(true);
    expect(html).toContain(WORKDAYS_UNREAD);
    expect(html).not.toContain(WORKDAYS_NOTE);
  });
});
