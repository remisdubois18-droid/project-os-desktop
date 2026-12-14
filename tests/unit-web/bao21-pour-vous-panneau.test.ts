/**
 * BAO-21, étape 2, relance 1 : (a) la section « Pour vous » est un enfant déclaré du panneau des rappels (`ReminderPanel`, propriété
 * `extra`), rendu à une place fixe : après les rappels du jour et « Cartes du tableau », juste avant « Réglages des rappels » — plus
 * de portail ni de nœud posé à la main dans un sous-arbre géré par React ; (b) « Pour vous » ne se relit que sur un avis d'élément,
 * de commentaire ou de droits (pas sur tout `data.changed`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import { computeCaseReminders } from '../../src/core/reminders/board-cards';
import type { Reminders } from '../../src/core/reminders/compute';
import { EMPTY_ACTIVITY } from '../../src/renderer/features/reminders/activity-data';
import { activityNoticesRelevant } from '../../src/renderer/features/reminders/activity-model';
import * as section from '../../src/renderer/features/reminders/activity-section';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';

const none: Reminders = { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 }, total: 0 };
const cases = computeCaseReminders([{ id: 'p1', name: 'Tableau', cards: [{ id: 'c1', ref: 'C-1', title: 'Payer', dues: ['2026-11-01'] }] }], '2026-11-19');
const board = { groups: [{ key: 'overdue' as const, lines: [] }, { key: 'soon' as const, lines: [] }], counts: { overdue: 0, soon: 0 }, total: 0, skippedDone: 0 };

const panel = (extra?: unknown) =>
  renderToStaticMarkup(
    createElement(ReminderPanel, {
      reminders: none,
      today: '2026-11-19',
      settings: { available: true, enabled: true, frequency: 'launch' as const, hour: 9, background: false },
      skipped: { projects: 0, failed: 0, phases: 0 },
      onOpen: () => undefined,
      onSettings: () => undefined,
      settingsError: null,
      board,
      cases,
      extra: extra as never,
    }),
  );

describe('place de « Pour vous » dans le panneau', () => {
  it('rendue dans le panneau, juste avant « Réglages des rappels », après « Cartes du tableau »', () => {
    const html = panel(createElement(section.ActivitySection, { load: { ...EMPTY_ACTIVITY, identified: true, team: true }, onOpen: () => undefined }));
    const start = html.indexOf('data-testid="reminders-panel"');
    const act = html.indexOf('data-testid="activity-section"');
    const settings = html.indexOf('<fieldset class="reminders-settings" data-testid="reminders-settings"');
    const cards = html.indexOf('Cartes du tableau');
    expect(start).toBeGreaterThanOrEqual(0);
    expect(cards).toBeGreaterThan(start);
    expect(act).toBeGreaterThan(cards);
    expect(settings).toBeGreaterThan(act);
    // Rien entre la fin de la section et les réglages.
    expect(html.slice(html.indexOf('</section>', act) + '</section>'.length, settings)).toBe('');
  });

  it('sans section : le panneau est rendu comme avant (aucun emplacement vide)', () => {
    const html = panel();
    expect(html).not.toContain('activity');
  });

  it('plus de portail : `InReminderPanel` n’existe plus', () => {
    expect('InReminderPanel' in section).toBe(false);
  });
});

const n = (entityKind: string, action = 'x'): ChangeNotice => ({ entityKind, entityId: 'e', projectId: null, action }) as ChangeNotice;

describe('relecture de « Pour vous »', () => {
  it('sur un avis d’élément, de commentaire ou de droits', () => {
    expect(activityNoticesRelevant([n('item')])).toBe(true);
    expect(activityNoticesRelevant([n('comment')])).toBe(true);
    expect(activityNoticesRelevant([n('access_account', 'access.account_selected')])).toBe(true);
    expect(activityNoticesRelevant([n('access_role')])).toBe(true);
    expect(activityNoticesRelevant([n('access_assignment')])).toBe(true);
    expect(activityNoticesRelevant([n('board'), n('item')])).toBe(true);
  });

  it('pas sur les autres avis (ni sur un refus inscrit)', () => {
    expect(activityNoticesRelevant([])).toBe(false);
    expect(activityNoticesRelevant([n('board'), n('document'), n('phase')])).toBe(false);
    expect(activityNoticesRelevant([n('access_denial')])).toBe(false);
  });
});
