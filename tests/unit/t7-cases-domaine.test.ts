/** T7b, étape 7 : règles pures des détails d'une case (src/core/domain/checklist-cases.ts). « Aujourd'hui » est toujours injecté : dates fixes. */
import { describe, expect, it } from 'vitest';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { isCaseLate, isValidDay, lateBadge, lateCount, normalizeAssignee, normalizeDueOn, planCaseToCard } from '../../src/core/domain/checklist-cases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { boardMethod_1_2_0 as boardMethod } from '../../src/core/methods/builtin/board-1.2.0';

describe('T7b : responsable', () => {
  it('blancs retirés, vide = aucun, 200 signes au plus, contrôle refusé', () => {
    expect(normalizeAssignee('  Camille  ')).toEqual({ ok: true, value: 'Camille' });
    expect(normalizeAssignee('   ')).toEqual({ ok: true, value: null });
    expect(normalizeAssignee(null)).toEqual({ ok: true, value: null });
    expect(normalizeAssignee('x'.repeat(200))).toMatchObject({ ok: true });
    expect(normalizeAssignee('x'.repeat(201))).toMatchObject({ ok: false });
    expect(normalizeAssignee('a\u0000b')).toMatchObject({ ok: false });
    expect(normalizeAssignee('a\nb')).toMatchObject({ ok: false });
  });
});

describe('T7b : échéance', () => {
  it('AAAA-MM-JJ valide ; le 31 février, la forme hostile et l’heure refusés ; vide = aucune', () => {
    expect(normalizeDueOn('2026-03-15')).toEqual({ ok: true, value: '2026-03-15' });
    expect(normalizeDueOn('')).toEqual({ ok: true, value: null });
    expect(normalizeDueOn(null)).toEqual({ ok: true, value: null });
    for (const bad of ['2026-02-31', '2026-13-01', '2026-00-10', '15/03/2026', '2026-3-5', '2026-03-15T10:00', '<script>', '2026-03-15 ', 'x'.repeat(5000)]) {
      if (bad === '2026-03-15 ') continue; // les blancs de bord sont retirés
      expect(normalizeDueOn(bad), bad).toMatchObject({ ok: false });
    }
    expect(isValidDay('2028-02-29')).toBe(true);
    expect(isValidDay('2026-02-29')).toBe(false);
  });
  it('en retard : non cochée et passée, « aujourd’hui » injecté ; le jour même n’est pas en retard', () => {
    const today = '2026-03-15';
    expect(isCaseLate({ done: false, dueOn: '2026-03-14' }, today)).toBe(true);
    expect(isCaseLate({ done: false, dueOn: '2026-03-15' }, today)).toBe(false);
    expect(isCaseLate({ done: false, dueOn: '2026-03-16' }, today)).toBe(false);
    expect(isCaseLate({ done: true, dueOn: '2026-01-01' }, today)).toBe(false);
    expect(isCaseLate({ done: false, dueOn: null }, today)).toBe(false);
    expect(lateCount(['2026-03-01', '2026-03-14', '2026-03-15', '2026-04-01'], today)).toBe(2);
    expect(lateBadge(0)).toBeNull();
    expect(lateBadge(1)).toBe('1 case en retard');
    expect(lateBadge(3)).toBe('3 cases en retard');
  });
});

describe('T7b : plan de conversion en carte', () => {
  const simple = simpleMethod.objectTypes.find((t) => t.key === 'action') as ObjectTypeDef;
  const board = boardMethod.objectTypes.find((t) => t.key === 'carte') as ObjectTypeDef;
  const bare: ObjectTypeDef = { ...simple, roles: {} };
  const text = 'x'.repeat(500);

  it('type avec rôle d’échéance de tâche (`due`, cockpit : cockpit.ts:96) : responsable et échéance repris ; titre tel quel (500 signes, aucune coupe)', () => {
    const p = planCaseToCard(simple, { text, assignee: 'Camille', dueOn: '2026-03-01' });
    expect(p).toMatchObject({ typeKey: 'action', title: text, dueRole: 'due', assigneeCopied: true });
    expect(p.title.length).toBe(500);
    expect(p.fields).toEqual({ [simple.roles!.assignee!]: 'Camille', [simple.roles!.due!]: '2026-03-01' });
  });
  it('type sans `due` mais avec `date` (tableau fourni : rappels « Cartes du tableau », board-cards.ts:61) : l’échéance va dans la date', () => {
    const p = planCaseToCard(board, { text: 'Une case', assignee: null, dueOn: '2026-03-01' });
    expect(p.dueRole).toBe('date');
    expect(p.fields).toEqual({ [board.roles!.date!]: '2026-03-01' });
    expect(p.assigneeCopied).toBe(false);
  });
  it('type sans rôle d’échéance ni de responsable : rien n’est repris et le plan le dit ; case sans échéance : « empty »', () => {
    expect(planCaseToCard(bare, { text: 'T', assignee: 'Camille', dueOn: '2026-03-01' })).toMatchObject({ fields: {}, dueRole: 'none', assigneeCopied: false });
    expect(planCaseToCard(bare, { text: 'T', assignee: null, dueOn: null })).toMatchObject({ fields: {}, dueRole: 'empty' });
  });
});
