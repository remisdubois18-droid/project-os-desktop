/**
 * T7, étape 11 bis (D-112, D-127) — calcul pur des lignes « case » du groupe « Cartes du tableau ». Date injectée (jamais « aujourd'hui »).
 * Les nombres de `computeBoardCardReminders` (donc la notification de bureau) ne bougent pas : ils ne reçoivent aucune case.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { caseLateLabel, computeBoardCardReminders, computeCaseReminders, type CaseCardProject } from '../../src/core/reminders/board-cards';
import { computeReminders } from '../../src/core/reminders/compute';
import { boardMethod_1_2_0 } from '../../src/core/methods/builtin';

const TODAY = '2026-11-03';
const project = (cards: CaseCardProject['cards']): CaseCardProject => ({ id: 'p', name: 'Projet', cards });

describe('lignes « case »', () => {
  it('une ligne par carte ayant une case non cochée dont l’échéance est passée', () => {
    const r = computeCaseReminders([project([
      { id: 'a', ref: 'C-1', title: 'A', dues: ['2026-11-02', '2026-10-20', '2026-12-01'] },
      { id: 'b', ref: 'C-2', title: 'B', dues: ['2026-11-03', '2026-11-04'] }, // aujourd'hui et demain : pas en retard
      { id: 'c', ref: 'C-3', title: 'C', dues: [] },
    ])], TODAY);
    expect(r.total).toBe(1);
    expect(r.lines[0]!.late).toBe(2);
    expect(r.lines[0]!.line).toMatchObject({ itemId: 'a', date: '2026-10-20', days: -14, projectName: 'Projet' });
  });

  it('la date est injectée : le même jeu donne un autre résultat à une autre date', () => {
    const cards = [{ id: 'a', ref: 'C-1', title: 'A', dues: ['2026-11-10'] }];
    expect(computeCaseReminders([project(cards)], '2026-11-09').total).toBe(0);
    expect(computeCaseReminders([project(cards)], '2026-11-11').total).toBe(1);
  });

  it('date du jour invalide : aucune ligne, pas d’erreur', () => {
    expect(computeCaseReminders([project([{ id: 'a', ref: null, title: 'A', dues: ['2020-01-01'] }])], '').total).toBe(0);
  });

  it('tri : la plus ancienne échéance d’abord, puis la référence', () => {
    const r = computeCaseReminders([project([
      { id: 'b', ref: 'C-10', title: 'B', dues: ['2026-10-05'] },
      { id: 'a', ref: 'C-2', title: 'A', dues: ['2026-10-05'] },
      { id: 'c', ref: 'C-3', title: 'C', dues: ['2026-09-01'] },
    ])], TODAY);
    expect(r.lines.map((l) => l.line.ref)).toEqual(['C-3', 'C-2', 'C-10']);
  });

  it('accords : « 1 case en retard », « 3 cases en retard »', () => {
    expect(caseLateLabel(1)).toBe('1 case en retard');
    expect(caseLateLabel(3)).toBe('3 cases en retard');
  });

  it('une ligne ne porte jamais de texte de case', () => {
    const r = computeCaseReminders([project([{ id: 'a', ref: 'C-1', title: 'A', dues: ['2020-01-01'] }])], TODAY);
    expect(Object.keys(r.lines[0]!.line).sort()).toEqual(['date', 'days', 'group', 'itemId', 'phaseKey', 'projectId', 'projectName', 'ref', 'title']);
  });
});

describe('aucun nombre existant ne bouge', () => {
  it('les rappels du projet et les nombres des cartes sont identiques avec ou sans cases', () => {
    const before = computeBoardCardReminders([], TODAY, 3);
    computeCaseReminders([project([{ id: 'a', ref: 'C-1', title: 'A', dues: ['2020-01-01'] }])], TODAY);
    expect(computeBoardCardReminders([], TODAY, 3)).toEqual(before);
    expect(computeReminders([], TODAY).total).toBe(0);
    expect(computeBoardCardReminders([{ id: 'b', name: 'T', definition: boardMethod_1_2_0, items: [], doneIds: new Set() }], TODAY, 3).total).toBe(0);
  });

  it('la notification de bureau ne lit aucune case', () => {
    const src = readFileSync('src/renderer/shell/board-reminder.ts', 'utf8');
    expect(src).not.toMatch(/caseProjects|computeCaseReminders/);
    expect(src).toContain('computeBoardCardReminders(d.boardProjects, d.today, lead).counts');
  });

  it('le calcul des cases ne touche ni le projet ni le tableau de bord', () => {
    const src = readFileSync('src/core/reminders/board-cards.ts', 'utf8');
    expect(src).not.toMatch(/cockpit|dashboard/);
  });
});
