/**
 * BAO-11, étape 1 — vue RAID calculée par une fonction pure, sur quinze éléments écrits à la main : quatre sections,
 * un élément une seule fois, ouverts par défaut, tous les états sur demande, nombres par section, tri.
 */
import { describe, expect, it } from 'vitest';
import { computeRaidOverview, resolveRaidConfig } from '../../src/core/raid';
import { item, raidItems, raidMethod } from '../fixtures/raid/projet';

const def = raidMethod(true);
const view = (opts: Parameters<typeof computeRaidOverview>[3] = {}) => computeRaidOverview(def, resolveRaidConfig(def), raidItems(), opts);
const sec = (v: ReturnType<typeof view>, key: string) => v.sections.find((s) => s.key === key)!;
const refs = (v: ReturnType<typeof view>) => Object.fromEntries(v.sections.map((s) => [s.key, s.rows.map((r) => r.ref)]));

describe('vue RAID', () => {
  it('ouverts par défaut, triés par date (sans date à la fin) puis référence', () => {
    const v = view();
    expect(v.sections.map((s) => s.key)).toEqual(['risks', 'assumptions', 'problems', 'decisions', 'actions']);
    expect(refs(v)).toEqual({ risks: ['RQ-2', 'RQ-1', 'RQ-4'], assumptions: [], problems: ['PB-1', 'PB-3'], decisions: ['D-1'], actions: ['A-1', 'A-2', 'A-10'] });
    expect(v.sections.map((s) => [s.rows.length, s.total])).toEqual([
      [3, 4],
      [0, 0],
      [2, 3],
      [1, 2],
      [3, 4],
    ]);
  });

  it('tous les états sur demande ; tri par référence (ordre naturel)', () => {
    const v = view({ scope: 'all', sort: 'ref' });
    expect(refs(v)).toEqual({ risks: ['RQ-1', 'RQ-2', 'RQ-3', 'RQ-4'], assumptions: [], problems: ['PB-1', 'PB-2', 'PB-3'], decisions: ['D-1', 'D-2'], actions: ['A-1', 'A-2', 'A-3', 'A-10'] });
    const ids = v.sections.flatMap((s) => s.rows.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('id-R-1');
    expect(ids).not.toContain('id-A-5');
  });

  it('colonnes tirées des rôles : personne en charge, date, priorité, état', () => {
    const v = view();
    const a1 = sec(v, 'actions').rows[0]!;
    expect(a1).toMatchObject({ ref: 'A-1', assignee: 'Bob', date: '2026-11-26', priority: 'Haute', stateLabel: 'À faire', category: 'todo', typeLabel: 'Action' });
    expect(v.sections[0]!.rows[1]).toMatchObject({ ref: 'RQ-1', assignee: 'Alice', date: '2026-12-10', priority: null, stateLabel: 'Identifié' });
    expect(sec(v, 'decisions').rows[0]).toMatchObject({ ref: 'D-1', assignee: 'Alice', date: '2026-11-28' });
    expect(sec(v, 'actions').rows[2]).toMatchObject({ ref: 'A-10', date: null, stateLabel: 'Bloquée', category: 'active' });
  });

  it('bloc absent : section « Problèmes » non configurée, qui le dit ; les problèmes n’apparaissent nulle part', () => {
    const d = raidMethod(false);
    const v = computeRaidOverview(d, resolveRaidConfig(d), raidItems(), { scope: 'all' });
    const p = sec(v, 'problems');
    expect(p).toMatchObject({ key: 'problems', configured: false, rows: [], total: 0 });
    expect(p.note).toBe('La méthode de ce projet ne suit pas de problèmes.');
    expect(v.sections.flatMap((s) => s.rows.map((r) => r.ref)).filter((r) => r.startsWith('PB'))).toEqual([]);
    expect(v.sections[0]!.rows).toHaveLength(4);
  });

  it('un type d’action désigné comme problème n’apparaît qu’une fois, dans « Problèmes »', () => {
    const d = raidMethod({ problems: [{ typeKey: 'action' }] });
    const v = computeRaidOverview(d, resolveRaidConfig(d), raidItems());
    expect(refs(v).problems).toEqual(['A-1', 'A-2', 'A-10']);
    expect(sec(v, 'actions')).toMatchObject({ configured: false, rows: [], note: 'La méthode de ce projet n’a aucun type « actions ».' });
  });

  it('bloc invalide : problèmes rendus, section « Problèmes » non configurée', () => {
    const d = raidMethod({ problems: [{ typeKey: 'risque' }] });
    const v = computeRaidOverview(d, resolveRaidConfig(d), raidItems());
    expect(v.issues).toHaveLength(1);
    expect(sec(v, 'problems').note).toBe('Le suivi des problèmes est mal réglé dans la méthode : corrigez-le dans Méthodes, onglet « Modules ».');
    expect(refs(v).risks).toEqual(['RQ-2', 'RQ-1', 'RQ-4']);
  });

  it('élément copié (copie partielle) exclu, comme dans les revues, les décisions et les rappels', () => {
    const all = [...raidItems(), item('action', 'A-77', 'Copie', 'a_faire', { echeance: '2026-11-22' }, { copy: true })];
    const v = computeRaidOverview(def, resolveRaidConfig(def), all, { scope: 'all' });
    expect(v.sections.flatMap((s) => s.rows).some((r) => r.ref === 'A-77')).toBe(false);
    expect(v.sections.find((s) => s.key === 'actions')!.total).toBe(4);
  });
});
