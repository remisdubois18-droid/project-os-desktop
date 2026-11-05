/**
 * TL1B, étape 1 (UC-15, UC-16 partiels ; D-66, D-69) — le calcul pur des « Cartes du tableau » : quelles cartes, quel retard,
 * quelle échéance proche, quel délai, quelle marque « Terminé ». Il se pose à côté de `compute.ts`, qui ne change pas : aucune
 * carte retenue n'est dans les rappels du projet, et la règle de retard est celle de `cardDatePassedIds` (TL1, parité).
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { cardDatePassedIds } from '../../src/core/domain/card-dates';
import { BUILTIN_METHODS, boardMethod_1_2_0, phasesMethod_1_3_0 } from '../../src/core/methods/builtin';
import {
  BOARD_LEAD_DAYS,
  DEFAULT_BOARD_LEAD,
  boardCardItems,
  computeBoardCardReminders,
  normalizeBoardLead,
  type BoardCardProject,
} from '../../src/core/reminders/board-cards';
import { computeReminders } from '../../src/core/reminders/compute';

const TODAY = '2026-10-30';
let seq = 0;
const item = (over: Partial<Item> & { date?: unknown; typeKey?: string }): Item => {
  const { date, ...rest } = over;
  const n = ++seq;
  return {
    id: `id-${n}`,
    projectId: 'p1',
    typeKey: 'carte',
    ref: `C-${n}`,
    title: `Carte ${n}`,
    state: null,
    fields: date === undefined ? {} : { echeance: date as never },
    phase: null,
    origin: 'manual' as never,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 'x',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 'x',
    rev: 1,
    deletedAt: null,
    ...rest,
  } as Item;
};

const project = (items: Item[], done: string[] | null = [], def: MethodDefinition = boardMethod_1_2_0): BoardCardProject => ({
  id: 'p1',
  name: 'Tableau',
  definition: def,
  items,
  doneIds: done === null ? null : new Set(done),
});

const ids = (r: ReturnType<typeof computeBoardCardReminders>, g: 'overdue' | 'soon') => r.groups.find((x) => x.key === g)!.lines.map((l) => l.itemId);

describe('quelles cartes sont retenues', () => {
  it('une carte sans étapes, dans une vue Kanban, avec une date valide en rôle « date »', () => {
    const a = item({ date: '2026-10-29' });
    const r = computeBoardCardReminders([project([a])], TODAY, 3);
    expect(ids(r, 'overdue')).toEqual([a.id]);
    expect(r.total).toBe(1);
  });

  it('un type à étapes n’est jamais retenu (le projet à phases garde ses rappels)', () => {
    const action = item({ typeKey: 'action', state: 'todo', fields: { echeance: '2026-10-01' } as never });
    expect(computeBoardCardReminders([project([action], [], phasesMethod_1_3_0)], TODAY, 3).total).toBe(0);
    expect(boardCardItems(phasesMethod_1_3_0, [action])).toEqual([]);
  });

  it('un type avec un rôle « échéance de tâche », un jalon, une réunion ou une décision n’est pas retenu', () => {
    const base = boardMethod_1_2_0.objectTypes[0]!;
    const variants: Record<string, MethodDefinition> = {
      due: { ...boardMethod_1_2_0, objectTypes: [{ ...base, fields: [...base.fields, { key: 'due', label: 'Échéance de tâche', type: 'date' }], roles: { ...base.roles, due: 'due' } }] },
      milestone: { ...boardMethod_1_2_0, objectTypes: [{ ...base, traits: ['action', 'milestone'] }] },
      meeting: { ...boardMethod_1_2_0, objectTypes: [{ ...base, traits: ['action', 'meeting'] }] },
      decision: { ...boardMethod_1_2_0, objectTypes: [{ ...base, traits: ['action', 'decision'] }] },
    };
    for (const [name, def] of Object.entries(variants)) {
      const c = item({ date: '2026-10-01' });
      expect(computeBoardCardReminders([project([c], [], def)], TODAY, 3).total, name).toBe(0);
    }
  });

  it('un type absent de toute vue Kanban n’est pas retenu', () => {
    const def: MethodDefinition = { ...boardMethod_1_2_0, views: boardMethod_1_2_0.views.filter((v) => v.kind !== 'kanban') };
    expect(computeBoardCardReminders([project([item({ date: '2026-10-01' })], [], def)], TODAY, 3).total).toBe(0);
  });

  it('carte supprimée, copie, type inconnu : exclues', () => {
    const items = [item({ date: '2026-10-01', deletedAt: '2026-10-02T00:00:00Z' }), item({ date: '2026-10-01', copy: true }), item({ date: '2026-10-01', typeKey: 'inconnu' })];
    expect(computeBoardCardReminders([project(items)], TODAY, 3).total).toBe(0);
  });

  it('projet copie : ignoré', () => {
    expect(computeBoardCardReminders([{ ...project([item({ date: '2026-10-01' })]), copy: true }], TODAY, 3).total).toBe(0);
  });

  it('date mal formée, absente ou hostile : ignorée sans exception', () => {
    const hostile = ['', 'demain', '2026-02-31', '2026-13-01', 42, null, 'x'.repeat(10_000), '2026-10-1', { a: 1 }];
    const items = [item({}), ...hostile.map((d) => item({ date: d }))];
    const r = computeBoardCardReminders([project(items)], TODAY, 3);
    expect(r.total).toBe(0);
  });

  it('projet à phases dont la méthode contient un type sans étapes dans une vue Kanban et un champ en date : ses cartes sont retenues, ses tâches à étapes jamais', () => {
    const def: MethodDefinition = {
      ...phasesMethod_1_3_0,
      objectTypes: [...phasesMethod_1_3_0.objectTypes, { ...boardMethod_1_2_0.objectTypes[0]! }],
      views: phasesMethod_1_3_0.views.map((v) => (v.kind === 'kanban' ? { ...v, typeKeys: [...v.typeKeys, 'carte'] } : v)),
    };
    const card = item({ date: '2026-10-01' });
    const task = item({ typeKey: 'action', state: 'todo', fields: { echeance: '2026-10-01' } as never });
    const r = computeBoardCardReminders([project([card, task], [], def)], TODAY, 3);
    expect(ids(r, 'overdue')).toEqual([card.id]);
    expect(boardCardItems(def, [card, task]).map((i) => i.id)).toEqual([card.id]);
  });
});

describe('retard, échéance proche, délai', () => {
  it('en retard : strictement avant aujourd’hui ; le jour même n’est pas en retard mais proche', () => {
    const past = item({ date: '2026-10-29' });
    const same = item({ date: '2026-10-30' });
    const r = computeBoardCardReminders([project([past, same])], TODAY, 0);
    expect(ids(r, 'overdue')).toEqual([past.id]);
    expect(ids(r, 'soon')).toEqual([same.id]);
  });

  // CAL-e : « Me prévenir » compte des jours de travail (vendredi 30 octobre 2026 ; le 11 novembre est férié). Tableau écrit à la main.
  const LEAD_TABLE: Record<number, [string, string]> = { 0: ['2026-10-30', '2026-11-02'], 1: ['2026-11-02', '2026-11-03'], 3: ['2026-11-04', '2026-11-05'], 7: ['2026-11-10', '2026-11-12'] };
  it.each([...BOARD_LEAD_DAYS])('délai %i jours de travail : le dernier jour est inclus, le suivant exclu', (lead) => {
    const [lastDay, nextDay] = LEAD_TABLE[lead]!;
    const a = item({ date: lastDay });
    const b = item({ date: nextDay });
    const r = computeBoardCardReminders([project([a, b])], TODAY, lead);
    expect(ids(r, 'soon')).toEqual([a.id]);
  });

  it('fin de mois, fin d’année et 29 février 2028', () => {
    const cases: [string, number, string, string][] = [
      ['2026-10-30', 3, '2026-11-04', '2026-11-05'],
      ['2026-12-30', 3, '2027-01-05', '2027-01-06'], // 31 décembre, (1er janvier férié), 4 et 5 janvier
      ['2028-02-27', 3, '2028-03-01', '2028-03-02'],
      ['2028-02-27', 1, '2028-02-28', '2028-02-29'],
      ['2028-02-28', 1, '2028-02-29', '2028-03-01'],
    ];
    for (const [today, lead, inside, outside] of cases) {
      const a = item({ date: inside });
      const b = item({ date: outside });
      const r = computeBoardCardReminders([project([a, b])], today, lead);
      expect(ids(r, 'soon'), `${today}+${lead}`).toEqual([a.id]);
    }
  });

  it('délai hors liste, négatif ou illisible : ramené à 3 sans exception', () => {
    expect(DEFAULT_BOARD_LEAD).toBe(3);
    for (const bad of [2, -1, 99999, 3.5, '3', null, undefined, NaN, {}, [1]]) expect(normalizeBoardLead(bad)).toBe(3);
    for (const good of [0, 1, 3, 7]) expect(normalizeBoardLead(good)).toBe(good);
    const a = item({ date: '2026-11-04' });
    const b = item({ date: '2026-11-05' });
    const r = computeBoardCardReminders([project([a, b])], TODAY, 99 as never);
    expect(ids(r, 'soon')).toEqual([a.id]);
  });

  it('la carte reste en retard sans ancienneté maximale', () => {
    const old = item({ date: '2020-01-01' });
    expect(ids(computeBoardCardReminders([project([old])], TODAY, 3), 'overdue')).toEqual([old.id]);
  });

  it('chaque ligne dit son écart en jours, chaque nombre égale le nombre de lignes', () => {
    const items = [item({ date: '2026-10-27' }), item({ date: '2026-10-30' }), item({ date: '2026-11-01' }), item({ date: '2026-12-31' })];
    const r = computeBoardCardReminders([project(items)], TODAY, 3);
    expect(r.counts).toEqual({ overdue: 1, soon: 2 });
    expect(r.total).toBe(3);
    expect(r.groups.map((g) => g.key)).toEqual(['overdue', 'soon']);
    for (const g of r.groups) expect(g.lines.length).toBe(r.counts[g.key]);
    expect(r.groups[0]!.lines[0]!.days).toBe(-3);
    expect(r.groups[1]!.lines.map((l) => l.days)).toEqual([0, 2]);
    expect(r.groups.flatMap((g) => g.lines).every((l) => l.group === 'overdue' || l.group === 'soon')).toBe(true);
  });

  it('ordre : date puis référence naturelle (C-10 après C-9)', () => {
    const c9 = item({ date: '2026-10-01', ref: 'C-9' });
    const c10 = item({ date: '2026-10-01', ref: 'C-10' });
    const early = item({ date: '2026-09-01', ref: 'C-20' });
    const r = computeBoardCardReminders([project([c10, c9, early])], TODAY, 3);
    expect(r.groups[0]!.lines.map((l) => l.ref)).toEqual(['C-20', 'C-9', 'C-10']);
  });

  it('aujourd’hui illisible : rien, sans exception', () => {
    expect(computeBoardCardReminders([project([item({ date: '2026-10-01' })])], 'demain', 3).total).toBe(0);
  });
});

describe('marque « Terminé »', () => {
  it('une carte cochée ne rappelle rien (en retard comme proche)', () => {
    const late = item({ date: '2026-10-01' });
    const soon = item({ date: '2026-11-01' });
    const r = computeBoardCardReminders([project([late, soon], [late.id, soon.id])], TODAY, 3);
    expect(r.total).toBe(0);
    expect(r.skippedDone).toBe(0);
  });

  it('marque non lisible ou non chargée : aucune ligne de ce projet, projet compté parmi les sautés (une seule fois)', () => {
    const items = [item({ date: '2026-10-01' }), item({ date: '2026-11-01' })];
    const r = computeBoardCardReminders([project(items, null)], TODAY, 3);
    expect(r.total).toBe(0);
    expect(r.skippedDone).toBe(1);
  });

  it('un projet sans carte candidate datée n’est pas compté parmi les sautés', () => {
    expect(computeBoardCardReminders([project([item({})], null)], TODAY, 3).skippedDone).toBe(0);
  });
});

describe('pureté, parité, recoupement', () => {
  it('résultat identique à l’appel répété ; entrées gelées non modifiées ; aujourd’hui est un paramètre', () => {
    const items = [item({ date: '2026-10-01' }), item({ date: '2026-11-01' })];
    for (const i of items) {
      Object.freeze(i.fields);
      Object.freeze(i);
    }
    const p = project(items);
    const a = computeBoardCardReminders([p], TODAY, 3);
    const b = computeBoardCardReminders([p], TODAY, 3);
    expect(b).toEqual(a);
    expect(computeBoardCardReminders([p], '2026-11-05', 3).counts).toEqual({ overdue: 2, soon: 0 });
  });

  it('parité avec cardDatePassedIds de TL1 : mêmes identifiants en retard sur la même entrée', () => {
    const items = [item({ date: '2026-10-01' }), item({ date: '2026-10-30' }), item({ date: '2026-11-01' }), item({}), item({ date: '2026-09-01' })];
    const done = [items[4]!.id];
    const mine = ids(computeBoardCardReminders([project(items, done)], TODAY, 3), 'overdue');
    const theirs = cardDatePassedIds(boardMethod_1_2_0, items, TODAY, new Set(done), true, new Set());
    expect(new Set(mine)).toEqual(new Set(theirs));
  });

  it('aucune carte retenue ne figure dans computeReminders (recoupement impossible par construction)', () => {
    const items = [item({ date: '2026-10-01' }), item({ date: '2026-10-30' }), item({ date: '2026-11-01' })];
    const mine = computeBoardCardReminders([project(items)], TODAY, 7);
    const theirs = computeReminders([{ id: 'p1', name: 'Tableau', definition: boardMethod_1_2_0, items }], TODAY);
    const inTheirs = new Set(theirs.groups.flatMap((g) => g.lines.map((l) => l.itemId)));
    for (const l of mine.groups.flatMap((g) => g.lines)) expect(inTheirs.has(l.itemId)).toBe(false);
    expect(mine.total).toBe(3);
    expect(theirs.total).toBe(0);
  });

  it('boardCardItems ne garde que la date de la carte et le nom de son responsable (référence, titre, date, responsable)', () => {
    const c = item({ date: '2026-10-01', fields: { echeance: '2026-10-01', description: 'SECRET', responsable: 'Camille', debut: '2026-09-01' } as never });
    const [kept] = boardCardItems(boardMethod_1_2_0, [c]);
    expect(kept!.fields).toEqual({ echeance: '2026-10-01', responsable: 'Camille' });
    expect(JSON.stringify(kept)).not.toContain('SECRET');
    expect(kept!.title).toBe(c.title);
    expect(kept!.ref).toBe(c.ref);
  });
});

describe('garde d’usage : la dernière version fournie « Tableau libre »', () => {
  it('range l’échéance en « date » et n’a aucun rôle « échéance de tâche » (D-66 et D-69, voir TL1 constat 6 et TL1B constat 7)', () => {
    const versions = BUILTIN_METHODS.filter((m) => m.key === 'builtin.board').sort((a, b) => a.version.localeCompare(b.version, 'fr', { numeric: true }));
    const last = versions[versions.length - 1]!;
    const type = last.objectTypes.find((t) => t.key === 'carte')!;
    expect(type.roles?.date, 'D-66 et D-69, voir TL1 constat 6 et TL1B constat 7').toBe('echeance');
    expect(type.roles?.due, 'D-66 et D-69, voir TL1 constat 6 et TL1B constat 7').toBeUndefined();
  });
});
