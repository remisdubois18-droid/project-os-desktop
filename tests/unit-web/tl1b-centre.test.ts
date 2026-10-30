/**
 * TL1B, étape 2b (UC-15, UC-16 partiels ; D-66, D-69) — le groupe « Cartes du tableau » du centre « Rappels » (rendu statique) :
 * placé après les groupes du projet, deux listes, lignes avec référence, titre, projet, échéance en toutes lettres et itinéraire
 * vers la fiche ; second nombre « Cartes N » séparé et jamais additionné ; liste « Me prévenir » ; accroches d'essai propres à
 * la section (aucun `data-group`, aucun `data-reminder-ref`) ; « Rien à signaler » exact ; aucun jargon, aucun « (s) ».
 * À l'étape 2b la notification n'existe pas et l'écran ne la mentionne pas (la case arrive à l'étape 3) : le contrôle des sources
 * est dans `tests/unit/tl1b-sources.test.ts` (projet « node », qui lit les fichiers).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { shellParams } from '../../src/core/contracts/api/shell';
import type { BoardCardReminders } from '../../src/core/reminders/board-cards';
import type { ReminderLine, Reminders } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import { boardBadgeName, boardCountName, boardSectionTitle, LEAD_LABELS } from '../../src/renderer/features/reminders/board-cards-model';
import { REMINDERS_EMPTY, badgeName, lineRoute, skippedMessages } from '../../src/renderer/features/reminders/reminders-model';

const line = (over: Partial<ReminderLine> & Pick<ReminderLine, 'group'>): ReminderLine => ({
  projectId: 'p1', projectName: 'Tableau perso', itemId: 'c1', ref: 'C-1', title: 'Appeler le plombier', date: '2026-10-27', days: -3, phaseKey: null, ...over,
});
const none: Reminders = { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0 }, total: 0 };
const project: Reminders = {
  groups: [{ key: 'overdue', lines: [{ ...line({ group: 'overdue' }), projectName: 'Alpha', ref: 'A-1', title: 'Relancer', itemId: 'a1' }] }, { key: 'milestones', lines: [] }, { key: 'meetings', lines: [] }, { key: 'soon', lines: [] }, { key: 'decisions', lines: [] }],
  counts: { overdue: 1, milestones: 0, meetings: 0, soon: 0, decisions: 0 },
  total: 1,
};
function cards(lines: ReminderLine[]): BoardCardReminders {
  const o = lines.filter((l) => l.group === 'overdue');
  const s = lines.filter((l) => l.group === 'soon');
  return { groups: [{ key: 'overdue', lines: o }, { key: 'soon', lines: s }], counts: { overdue: o.length, soon: s.length }, total: lines.length, skippedDone: 0 };
}
const overdue = line({ group: 'overdue' });
const soon = line({ group: 'soon', itemId: 'c2', ref: 'C-2', title: 'Réserver la salle', date: '2026-10-31', days: 2 });

const render = (r: Reminders, extra: Record<string, unknown> = {}, settingsAvailable = true) =>
  renderToStaticMarkup(
    createElement(ReminderPanel, {
      reminders: r, today: '2026-10-30', settings: { available: settingsAvailable, enabled: true, frequency: 'launch' as const },
      skipped: { projects: 0, failed: 0, phases: 0 }, onOpen: () => undefined, onSettings: () => undefined, settingsError: null, ...extra,
    }),
  );
const board = (b: BoardCardReminders, extra: Record<string, unknown> = {}, available = true) => render(project, { board: b, boardLead: 3, onBoardLead: () => undefined, ...extra }, available);

describe('la section « Cartes du tableau »', () => {
  it('est placée après les groupes du projet, avec deux listes et leurs lignes', () => {
    const html = board(cards([overdue, soon]));
    expect(html.indexOf('data-testid="board-cards-section"')).toBeGreaterThan(html.indexOf('data-group="overdue"'));
    expect(html).toContain('Cartes du tableau (2)');
    expect(html).toContain('data-board-group="overdue"');
    expect(html).toContain('data-board-group="soon"');
    expect(html).toContain('En retard');
    expect(html).toContain('Échéance proche');
    for (const t of ['C-1', 'Appeler le plombier', 'Tableau perso', 'en retard de 3 jours', 'C-2', 'Réserver la salle', 'dans 2 jours']) expect(html).toContain(t);
    expect(html).toContain('data-board-ref="C-1"');
    expect(lineRoute(overdue)).toEqual({ kind: 'project', projectId: 'p1', itemId: 'c1' });
  });

  it('n’écrit ni data-group ni data-reminder-ref dans la section : [data-group] ne compte que les groupes du projet', () => {
    const html = board(cards([overdue, soon]));
    const section = html.slice(html.indexOf('data-testid="board-cards-section"'));
    const end = section.indexOf('</section>');
    const inside = section.slice(0, end);
    expect(inside).not.toContain('data-group');
    expect(inside).not.toContain('data-reminder-ref');
    expect((html.match(/data-group=/g) ?? []).length).toBe(1); // le seul groupe du projet
    expect((html.match(/data-reminder-ref=/g) ?? []).length).toBe(1);
  });

  it('une liste vide est omise ; sans carte, la section n’existe pas', () => {
    const onlySoon = board(cards([soon]));
    expect(onlySoon).toContain('data-board-group="soon"');
    expect(onlySoon).not.toContain('data-board-group="overdue"');
    expect(board(cards([]))).not.toContain('board-cards-section');
  });

  it('le titre de la section et le conteneur du panneau reçoivent le focus par programme (tabindex -1)', () => {
    const html = board(cards([overdue]));
    expect(html).toMatch(/<div class="reminders-panel"[^>]*tabindex="-1"/);
    expect(html).toMatch(/<h3[^>]*tabindex="-1"[^>]*>Cartes du tableau \(1\)/);
  });
});

describe('nombres, nom du bouton, état vide', () => {
  it('le nom du bouton est celui d’aujourd’hui sans carte, suffixé avec ; le second nombre est séparé', () => {
    expect(boardBadgeName(0, 0)).toBe(badgeName(0));
    expect(boardBadgeName(4, 0)).toBe(badgeName(4));
    expect(boardBadgeName(0, 2)).toBe('Rappels du jour : aucun ; cartes du tableau : 2');
    expect(boardBadgeName(3, 1)).toBe('Rappels du jour : 3 ; cartes du tableau : 1');
    expect(boardCountName(2)).toBe('cartes du tableau : 2');
    expect(boardSectionTitle(2)).toBe('Cartes du tableau (2)');
  });

  it('« Rien à signaler » : absente quand il n’y a que des cartes, présente quand il n’y a rien', () => {
    expect(render(none, { board: cards([overdue]), boardLead: 3, onBoardLead: () => undefined })).not.toContain(REMINDERS_EMPTY);
    expect(render(none, { board: cards([]), boardLead: 3, onBoardLead: () => undefined })).toContain(REMINDERS_EMPTY);
    expect(render(none)).toContain(REMINDERS_EMPTY); // sans propriété neuve : comme avant
  });

  it('marque non lue : phrase exacte avec les accords, et plus de « Rien à signaler »', () => {
    expect(skippedMessages({ projects: 0, failed: 0, phases: 0, doneUnread: 2 })).toEqual(['Votre compte ne lit pas les cartes terminées de 2 projets : leurs cartes ne sont pas rappelées.']);
    expect(skippedMessages({ projects: 0, failed: 0, phases: 0, doneUnread: 1 })).toEqual(['Votre compte ne lit pas les cartes terminées de 1 projet : ses cartes ne sont pas rappelées.']);
    expect(skippedMessages({ projects: 0, failed: 0, phases: 0 })).toEqual([]);
    const html = render(none, { skipped: { projects: 0, failed: 0, phases: 0, doneUnread: 1 }, board: cards([]), boardLead: 3, onBoardLead: () => undefined });
    expect(html).toContain('ne lit pas les cartes terminées de 1 projet');
    expect(html).not.toContain(REMINDERS_EMPTY);
  });
});

describe('liste « Me prévenir »', () => {
  it('est un select natif avec son label, quatre options, 3 jours avant choisi par défaut', () => {
    const html = board(cards([overdue]));
    expect(html).toMatch(/<label[^>]*for="([^"]+)"[^>]*>Me prévenir<\/label>/);
    expect(html).toMatch(/<select[^>]*id="[^"]+"/);
    expect(Object.values(LEAD_LABELS)).toEqual(['le jour même', '1 jour avant', '3 jours avant', '7 jours avant']);
    expect((html.match(/<option/g) ?? []).length).toBe(4);
    expect(html).toMatch(/<option value="3" selected="">3 jours avant<\/option>/);
    for (const v of Object.keys(LEAD_LABELS)) expect(shellParams['shell.setBoardReminderSettings'].safeParse({ leadDays: Number(v) }).success).toBe(true);
  });

  it('hors application de bureau : grisée, avec la phrase existante', () => {
    const html = board(cards([]), {}, false);
    expect(html).toMatch(/<select[^>]*disabled/);
    expect(html).toContain('ne sont disponibles que dans l’application de bureau');
  });

  it('à l’étape 2b, l’écran ne mentionne pas la notification des cartes (ni case, ni phrase)', () => {
    const html = board(cards([overdue, soon]));
    expect(html).not.toContain('Notification des cartes du tableau');
  });

  it('aucun jargon, aucun « (s) », aucune troncature', () => {
    const html = board(cards([overdue, soon]));
    expect(html).not.toMatch(/\(s\)/);
    expect(html).not.toMatch(/rôle|flux|clé|identifiant/i);
    expect(html).not.toContain('…');
  });
});
