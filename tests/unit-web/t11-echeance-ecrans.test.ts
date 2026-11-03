/**
 * T11b — écrans de l'échéance qui se répète, rendu statique : section de la fiche (case « Répéter l'échéance », cadence, pause, « Mois précédents »),
 * lecture seule, message annoncé « Échéance avancée… Annuler », phrases (mots simples, accords, promesses vraies). Le comportement (clics, clavier,
 * focus, annulation) est prouvé par `tests/e2e/t11-echeance.spec.ts`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AutomationState, DueOccurrenceRecord, DueRepeatRecord } from '../../src/core/contracts/api/automations';
import { DueRepeatSection } from '../../src/renderer/features/projects/DueRepeatSection';
import { RunMessage } from '../../src/renderer/features/projects/views/AutomationsDialog';
import * as M from '../../src/renderer/features/projects/views/automation-due-messages';
import type { AutomationsUi } from '../../src/renderer/features/projects/views/use-automations';

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const I = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const S = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d';
const def = { objectTypes: [{ key: 'action', label: 'Action', fields: [{ key: 'echeance', label: 'Échéance', type: 'date' }], traits: ['action'], roles: { due: 'echeance' } }], views: [] };
const item = (fields: Record<string, unknown>) => ({ id: I, projectId: P, typeKey: 'action', title: 'Rapport', ref: 'C-4', fields, deletedAt: null }) as never;
const repeat = (over: Partial<DueRepeatRecord> = {}): DueRepeatRecord => ({ series: S, cardId: I, viewKey: 'kanban', unit: 'month', every: 1, anchorDay: 10, paused: false, archivedAt: null, ...over });
const occurrence = (n: number): DueOccurrenceRecord => ({ id: `0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1b0${n}`, series: S, cardId: `0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1c0${n}`, nextCardId: I, dueOn: '2026-03-10', undone: false, doneAt: '2026-03-10T10:00:00.000Z' });
const ui = (over: Partial<AutomationsUi> = {}, state: Partial<AutomationState> = {}): AutomationsUi =>
  ({ dueSet: true, writable: true, state: { projectId: P, paused: false, buttons: [], runs: [], dueRepeats: [], dueOccurrences: [], ...state }, setDueRepeat: async () => undefined, ...over }) as never;
const render = (u: AutomationsUi, fields: Record<string, unknown> = { echeance: '2026-03-10' }, writable = true) =>
  renderToStaticMarkup(createElement(DueRepeatSection, { item: item(fields), def: def as never, projectId: P, ui: u, writable }));

describe('section « Échéance qui se répète » de la fiche', () => {
  it('sans répétition : la case « Répéter l’échéance » est là, décochée, active, avec l’aide', () => {
    const out = render(ui());
    expect(out).toContain(M.DUE_SECTION);
    expect(out).toContain(M.DUE_REPEAT_LABEL);
    expect(out).toMatch(/data-testid="due-repeat-toggle"/);
    expect(out).not.toMatch(/checked=""/);
    expect(out).not.toMatch(/data-testid="due-repeat-toggle"[^>]*disabled|disabled[^>]*data-testid="due-repeat-toggle"/);
    expect(out).toContain(M.DUE_HELP);
    expect(out).not.toContain('due-repeat-editor');
  });

  it('carte sans échéance : la case est grisée et la phrase dit pourquoi (décrite par aria-describedby)', () => {
    const out = render(ui(), {});
    expect(out).toMatch(/disabled/);
    expect(out).toContain('aria-describedby="card-due-why"');
    expect(out).toContain(M.DUE_NEEDS_DATE);
  });

  it('avec une répétition mensuelle : case cochée, cadence dite, jour gardé, pause, « Mois précédents » avec son nombre', () => {
    const out = render(ui({}, { dueRepeats: [repeat()], dueOccurrences: [occurrence(1), occurrence(2)] }));
    expect(out).toMatch(/checked=""/);
    expect(out).toContain('Chaque mois (le 10)');
    expect(out).toContain(M.DUE_PAUSE);
    expect(out).toContain('Mois précédents (2)');
    expect(out).toContain(M.DUE_ONLY_BOARD);
    expect(out).toContain(M.DUE_SAVE);
  });

  it('autre période : le lien s’appelle « Occurrences précédentes » ; en pause : la phrase le dit et le bouton propose de reprendre', () => {
    const out = render(ui({}, { dueRepeats: [repeat({ unit: 'week', every: 2, paused: true })] }));
    expect(out).toContain('Toutes les 2 semaines');
    expect(out).toContain('Occurrences précédentes (0)');
    expect(out).toContain(M.DUE_PAUSED_NOTE);
    expect(out).toContain(M.DUE_RESUME);
    expect(out).not.toContain(M.DUE_PAUSE);
  });

  it('pause du projet : dite ; occurrences remises sur le tableau par une annulation : non comptées', () => {
    const out = render(ui({}, { paused: true, dueRepeats: [repeat()], dueOccurrences: [occurrence(1), { ...occurrence(2), undone: true }] }));
    expect(out).toContain(M.DUE_PROJECT_PAUSED_NOTE);
    expect(out).toContain('Mois précédents (1)');
  });

  it('lecture seule (sans droit, projet clos…) : on lit la cadence et le lien, rien ne se règle', () => {
    const out = render(ui({ dueSet: false }, { dueRepeats: [repeat()], dueOccurrences: [occurrence(1)] }), { echeance: '2026-03-10' }, false);
    expect(out).toContain('Chaque mois (le 10)');
    expect(out).toContain('Mois précédents (1)');
    expect(out).not.toContain(M.DUE_SAVE);
    expect(out).not.toContain(M.DUE_PAUSE);
    expect(out).not.toContain('due-repeat-every');
    expect(out).toMatch(/data-testid="due-repeat-toggle"[^>]*disabled|disabled[^>]*data-testid="due-repeat-toggle"/);
  });

  it('un titre ou un texte est rendu comme du texte, jamais interprété (carte au titre piégé)', () => {
    const out = renderToStaticMarkup(createElement(DueRepeatSection, { item: { ...(item({ echeance: '2026-03-10' }) as object), title: '<img src=x onerror=alert(1)>' } as never, def: def as never, projectId: P, ui: ui({}, { dueRepeats: [repeat()] }), writable: true }));
    expect(out).not.toContain('<img');
  });
});

describe('message « Échéance avancée… Annuler »', () => {
  it('zone annoncée (role="status"), avec « Annuler » quand l’avance peut s’annuler, et « × » pour fermer', () => {
    const run = { id: P } as never;
    const out = renderToStaticMarkup(createElement(RunMessage, { note: { text: M.dueAdvanced('2026-12-10', 0, true), undo: { run, button: '' } }, messageRef: { current: null }, busy: false, onClose: () => undefined, onUndo: () => undefined }));
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('Occurrence rangée telle quelle. Échéance avancée au 10/12/2026.');
    expect(out).toContain('>Annuler<');
    expect(out).toContain(`aria-label="${M.DUE_CLOSE}"`.replace(M.DUE_CLOSE, 'Fermer le message'));
  });
  it('sans note : la zone est vide (et masquée par la feuille de style), rien à annoncer', () => {
    expect(renderToStaticMarkup(createElement(RunMessage, { note: null, messageRef: { current: null }, busy: false, onClose: () => undefined, onUndo: () => undefined }))).toMatch(/<div[^>]*role="status"[^>]*><\/div>/);
  });
});

describe('phrases', () => {
  const all = Object.entries(M).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as const] : []));
  it('mots simples : jamais « règle », « déclencheur », « événement », « script », « identifiant », « réplication », « quota »', () => {
    expect(all.length).toBeGreaterThan(20);
    for (const [k, v] of all) expect(v, k).not.toMatch(/\b(règles?|déclencheurs?|événements?|scripts?|identifiants?|réplication|quotas?)\b/i);
    for (const s of [M.dueAdvanced('2026-12-10', 3, true), M.dueRefused('La répétition est en pause.'), M.duePartial('2026-12-10', 'une étape a échoué.', false), M.dueUndone(2), M.dueUndoPartial(1, 'C-4 : à la main')]) expect(s).not.toMatch(/\b(règles?|déclencheurs?|événements?|scripts?|identifiants?|réplication|quotas?)\b/i);
  });
  it('accords : une période sautée / des périodes sautées ; une carte revenue / des cartes revenues', () => {
    expect(M.dueSkipped(0)).toBe('');
    expect(M.dueAdvanced('2026-07-10', 1, true)).toContain('1 période passée a été sautée');
    expect(M.dueAdvanced('2026-07-10', 3, true)).toContain('3 périodes passées ont été sautées');
    expect(M.dueUndone(1)).toContain('1 carte est revenue');
    expect(M.dueUndone(2)).toContain('2 cartes sont revenues');
  });
  it('promesses vraies : l’occurrence est rangée (pas supprimée), rien application fermée, avance depuis le tableau', () => {
    expect(M.DUE_HELP).toContain('rangée telle quelle');
    expect(M.DUE_HELP).toContain('Rien n’est supprimé');
    expect(M.DUE_HELP).toContain('application fermée');
    expect(M.DUE_ONLY_BOARD).toContain('depuis le tableau');
    expect(M.DUE_NO_RIGHT).toContain('reste cochée');
    expect(M.duePartial('2026-12-10', 'x', false)).toContain('rangez-la à la main');
  });
  it('cadences dites en mots simples', () => {
    expect(M.dueEveryText('day', 1)).toBe('Chaque jour');
    expect(M.dueEveryText('day', 10)).toBe('Tous les 10 jours');
    expect(M.dueEveryText('week', 1)).toBe('Chaque semaine');
    expect(M.dueEveryText('month', 3)).toBe('Tous les 3 mois');
    expect(M.previousLink('month')).toBe('Mois précédents');
    expect(M.previousLink('day')).toBe('Occurrences précédentes');
  });
});
