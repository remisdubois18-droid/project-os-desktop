/**
 * T11c — écrans des cartes qui se répètent, rendu statique : bandeau d'ouverture (zone annoncée), section « Cartes qui se répètent » de la fenêtre
 * « Boutons et cartes qui se répètent », phrases (dates en toutes lettres, accords, mots simples, promesses vraies). Le comportement (ouverture réelle, clics, clavier, focus,
 * annulation) est prouvé par `tests/e2e/t11-repetition.spec.ts`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AutomationState, CardRepeatRecord } from '../../src/core/contracts/api/automations';
import { AutomationRepeatsPanel } from '../../src/renderer/features/projects/views/AutomationRepeatsPanel';
import * as M from '../../src/renderer/features/projects/views/automation-repeat-messages';
import type { AutomationsUi } from '../../src/renderer/features/projects/views/use-automations';

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const T = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const C = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d';
const repeat = (over: Partial<CardRepeatRecord> = {}): CardRepeatRecord => ({ id: C, viewKey: 'kanban', templateId: T, column: '', unit: 'week', every: 1, firstOn: '2026-11-02', dueOffset: 3, paused: false, archivedAt: null, readable: true, lastOn: null, ...over });
const ui = (over: Partial<AutomationsUi> = {}, state: Partial<AutomationState> = {}): AutomationsUi =>
  ({
    writable: true,
    state: { projectId: P, paused: false, buttons: [], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [], ...state },
    templateTitle: () => '<b>Point hebdo</b>',
    columnLabel: () => 'En cours',
    saveRepeat: async () => undefined,
    setRepeatAside: async () => undefined,
    ...over,
  }) as never;
const board = async () => ({}) as never;
const render = (u: AutomationsUi) => renderToStaticMarkup(createElement(AutomationRepeatsPanel, { ui: u, canManage: true, editorBoard: board }));

describe('section « Cartes qui se répètent »', () => {
  it('sans répétition : l’aide dit quand la carte est créée (à l’ouverture, application ouverte) et que rien n’est archivé ; le bouton « Nouvelle carte qui se répète » est là', () => {
    const out = render(ui());
    expect(out).toContain(M.REPEATS_TITLE);
    expect(out).toContain(M.REPEATS_NONE);
    expect(out).toContain(M.REPEATS_HELP);
    expect(out).toContain('à l’ouverture du tableau');
    expect(out).toContain('Rien ne se crée tant que l’application est fermée');
    expect(out).toContain('n’archive jamais');
    expect(out).toContain(M.REPEAT_NEW);
  });

  it('une répétition est dite en mots simples (modèle, cadence, première date, échéance, colonne) ; modifier, mettre en pause, mettre de côté', () => {
    const out = render(ui({}, { cardRepeats: [repeat()] }));
    expect(out).toContain('Chaque semaine, à partir du 02/11/2026');
    expect(out).toContain('échéance de la carte créée : 3 jours de travail après');
    expect(out).toContain(M.REPEATS_TITLE);
    expect(out).toContain(M.REPEAT_COLUMN_INTAKE);
    expect(out).toContain(M.REPEAT_EDIT);
    expect(out).toContain(M.REPEAT_PAUSE);
    expect(out).toContain(M.REPEAT_ASIDE);
    expect(out).not.toContain('<b>'); // un titre de modèle est rendu comme du texte, jamais interprété
    expect(out).toContain('&lt;b&gt;Point hebdo');
  });

  it('en pause : « Reprendre la répétition » ; mise de côté : « Remettre en service » dans la liste des répétitions mises de côté', () => {
    expect(render(ui({}, { cardRepeats: [repeat({ paused: true })] }))).toContain(M.REPEAT_RESUME);
    const out = render(ui({}, { cardRepeats: [repeat({ archivedAt: '2026-11-03T10:00:00.000Z' })] }));
    expect(out).toContain(M.REPEATS_ASIDE);
    expect(out).toContain(M.REPEAT_RESTORE);
    expect(out).not.toContain(M.REPEAT_EDIT);
  });

  it('cadence illisible : « Illisible » et la phrase, aucune modification offerte', () => {
    const out = render(ui({}, { cardRepeats: [repeat({ readable: false })] }));
    expect(out).toContain(M.REPEAT_ILLEGIBLE);
    expect(out).toContain(M.REPEAT_ILLEGIBLE_HELP);
    expect(out).not.toContain(M.REPEAT_EDIT);
  });

  it('lecture seule (projet clos…) : on lit les répétitions, rien ne se règle', () => {
    const out = render(ui({ writable: false }, { cardRepeats: [repeat()] }));
    expect(out).toContain('Chaque semaine');
    expect(out).not.toContain(M.REPEAT_NEW);
    expect(out).not.toContain(M.REPEAT_EDIT);
    expect(out).not.toContain(M.REPEAT_PAUSE);
    expect(out).not.toContain(M.REPEAT_ASIDE);
  });
});

describe('phrases', () => {
  it('dates en toutes lettres : « 2, 9 et 16 novembre » ; mois différents ; années différentes', () => {
    expect(M.frDates(['2026-11-02'])).toBe('2 novembre');
    expect(M.frDates(['2026-11-02', '2026-11-09', '2026-11-16'])).toBe('2, 9 et 16 novembre');
    expect(M.frDates(['2026-09-28', '2026-11-02', '2026-11-09'])).toBe('28 septembre, 2 et 9 novembre');
    expect(M.frDates(['2025-12-28', '2026-01-04'])).toBe('28 décembre 2025 et 4 janvier 2026');
    expect(M.frDates([])).toBe('');
  });
  it('bandeau d’ouverture : cartes créées, dates passées, projet prêté, plafond', () => {
    expect(M.createdAtOpening(['Point hebdo'])).toBe('1 carte a été créée à l’ouverture : Point hebdo.');
    expect(M.createdAtOpening(['Point hebdo', 'Rapport du mois'])).toBe('2 cartes ont été créées à l’ouverture : Point hebdo, Rapport du mois.');
    expect(M.missedDates(['2026-11-02', '2026-11-09', '2026-11-16'], 0)).toBe('3 dates passées n’ont pas donné de carte : 2, 9 et 16 novembre.');
    expect(M.missedDates(['2026-11-09'], 0)).toBe('1 date passée n’a pas donné de carte : 9 novembre.');
    expect(M.missedDates(['2026-11-09', '2026-11-16'], 25)).toContain('et 25 autres plus anciennes');
    expect(M.blockedAtOpening(1, M.BLOCK_LENT)).toBe('Projet prêté : 1 carte devait être créée, elle ne l’a pas été.');
    expect(M.overCap(2)).toContain('10 cartes au plus');
    expect(M.BANNER_MISSED_BUTTON).toBe('Créer aussi les cartes manquées');
    expect(M.undoneOpening(2)).toContain('jamais supprimées');
    expect(M.undoneOpening(1)).toContain('jamais supprimée)');
  });
  it('mots simples : jamais « règle », « déclencheur », « événement », « script », « identifiant », « réplication », « quota » ; promesses vraies', () => {
    const all = Object.entries(M).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as const] : []));
    expect(all.length).toBeGreaterThan(30);
    for (const [k, v] of all) expect(v, k).not.toMatch(/\b(règles?|déclencheurs?|événements?|scripts?|identifiants?|réplication|quotas?)\b/i);
    expect(M.REPEATS_HELP).toContain('application ouverte');
    expect(M.REPEATS_HELP).toContain('Rien ne se crée tant que l’application est fermée');
    expect(M.REPEATS_HELP).toContain('une seule carte est créée');
  });
  it('lignes de répétition et d’échéance', () => {
    expect(M.everyText('day', 1)).toBe('Chaque jour');
    expect(M.everyText('month', 3)).toBe('Tous les 3 mois');
    expect(M.dueText(null)).toBe('Aucune échéance');
    expect(M.dueText(0)).toContain('le jour même');
    expect(M.repeatLine('month', 1, '2026-11-02', null)).toBe('Chaque mois, à partir du 02/11/2026 — aucune échéance');
  });
});
