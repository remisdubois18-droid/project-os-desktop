/**
 * BAO-16, lot B (D-274, CH-248 ; UC-16, UC-42) : noms de règles, responsables de case et titres de listes sur deux postes et un point
 * (postes simulés en processus). À l'origine, U+00AD est refusé (phrases d'aujourd'hui) ; une valeur déjà gardée qui le porte ne
 * bloque pas un autre changement ; une opération créée avec U+00AD sur un poste ancien est rejouée sans refus. Échappements seuls (B1).
 */
import { describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { boards, failedHere, opsOf, refusedHere, settle, VIEW, world } from './t11-montage';

const spec = (col: string) => ({ when: { kind: 'arrives', column: col }, only: [], then: [{ kind: 'done', done: true }] });
const db = (x: BackendApp) => x.requireSession().db;
/** Poste ancien simulé : l'opération en attente de N porte d'autres paramètres (ceux qu'un poste d'avant le lot B aurait écrits). */
const rewrite = (x: BackendApp, method: string, change: (p: Record<string, unknown>) => Record<string, unknown>) => {
  const op = opsOf(x, method).at(-1)!;
  db(x).run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify(change(JSON.parse(op.params!) as Record<string, unknown>)), op.id);
};

describe('BAO-16, lot B : origine, valeur gardée, rejeu', () => {
  it('à l’origine, U+00AD refusé dans un nom de règle, un titre de liste et un responsable ; une famille est admise dans un nom de règle', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    await expect(w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Rè\u00adgle', spec: spec(one.b.id) as never })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le nom d’une règle ne peut pas contenir de caractère de commande, de marque de direction ou de signe invisible.' });
    await expect(w.a.call('checklist.addList', { itemId: cards[0]!.id, title: 'Lis\u00adte' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le titre de la liste contient un caractère qui ne peut pas s’écrire.' });
    const c = (await w.a.call('checklist.add', { itemId: cards[0]!.id, text: 'Case' })).entries[0]!;
    await expect(w.a.call('checklist.setDetails', { id: c.id, assignee: 'Ca\u00admille', dueOn: null })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le nom du responsable contient un caractère qui ne peut pas s’écrire.' });
    const family = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
    await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: `Équipe ${family}`, spec: spec(one.b.id) as never });
    expect(db(w.a).all('SELECT name FROM automation_rules')).toEqual([{ name: `Équipe ${family}` }]);
  }, 300_000);

  it('valeur gardée avec U+00AD (écrite en base) : la règle change, l’échéance change, la liste se renomme ailleurs, sans refus', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    const rule = (await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Règle', spec: spec(one.b.id) as never })).rules[0]!;
    db(w.a).run('UPDATE automation_rules SET name = ? WHERE id = ?', 'Rè\u00adgle', rule.id);
    await w.a.call('rule.update', { projectId: pid, id: rule.id, name: 'Rè\u00adgle', spec: spec(one.a.id) as never });
    expect(db(w.a).get<{ name: string; spec: string }>('SELECT name, spec FROM automation_rules WHERE id = ?', rule.id)).toMatchObject({ name: 'Rè\u00adgle' });
    expect(db(w.a).get<{ spec: string }>('SELECT spec FROM automation_rules WHERE id = ?', rule.id)!.spec).toContain(one.a.id);
    const c = (await w.a.call('checklist.add', { itemId: cards[0]!.id, text: 'Case' })).entries[0]!;
    await w.a.call('checklist.setDetails', { id: c.id, assignee: 'Camille', dueOn: null });
    db(w.a).run('UPDATE checklist_items SET assignee = ? WHERE id = ?', 'Ca\u00admille', c.id);
    await w.a.call('checklist.setDetails', { id: c.id, assignee: 'Ca\u00admille', dueOn: '2026-05-01' });
    expect(db(w.a).get('SELECT assignee, due_on FROM checklist_items WHERE id = ?', c.id)).toEqual({ assignee: 'Ca\u00admille', due_on: '2026-05-01' });
    // Un autre responsable avec U+00AD, lui, reste refusé.
    await expect(w.a.call('checklist.setDetails', { id: c.id, assignee: 'Ni\u00adna', dueOn: '2026-05-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const list = (await w.a.call('checklist.addList', { itemId: cards[1]!.id, title: 'Liste' })).lists.at(-1)!;
    db(w.a).run('UPDATE checklist_lists SET title = ? WHERE id = ?', 'Lis\u00adte', list.id);
    await w.a.call('checklist.renameList', { id: list.id, title: 'Lis\u00adte' });
    await expect(w.a.call('checklist.renameList', { id: list.id, title: 'Autre\u00adliste' })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 300_000);

  it('opérations créées avec U+00AD (poste ancien) : règle, liste et responsable rejoués sans refus au point et sur A, gardés tels quels', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    const c = (await w.a.call('checklist.add', { itemId: cards[0]!.id, text: 'Case' })).entries[0]!;
    await settle(w);
    const rule = (await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Règle N', spec: spec(one.b.id) as never })).rules[0]!;
    rewrite(w.n, 'rule.create', (p) => ({ ...p, name: 'Rè\u00adgle N' }));
    db(w.n).run('UPDATE automation_rules SET name = ? WHERE id = ?', 'Rè\u00adgle N', rule.id);
    const list = (await w.n.call('checklist.addList', { itemId: cards[1]!.id, title: 'Liste N' })).lists.at(-1)!;
    rewrite(w.n, 'checklist.addList', (p) => ({ ...p, title: 'Lis\u00adte N' }));
    db(w.n).run('UPDATE checklist_lists SET title = ? WHERE id = ?', 'Lis\u00adte N', list.id);
    await w.n.call('checklist.setDetails', { id: c.id, assignee: 'Nina', dueOn: null });
    rewrite(w.n, 'checklist.setDetails', (p) => ({ ...p, assignee: 'Ni\u00adna' }));
    db(w.n).run('UPDATE checklist_items SET assignee = ? WHERE id = ?', 'Ni\u00adna', c.id);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(db(x).all('SELECT name FROM automation_rules WHERE id = ?', rule.id)).toEqual([{ name: 'Rè\u00adgle N' }]);
      expect(db(x).all('SELECT title FROM checklist_lists WHERE id = ?', list.id)).toEqual([{ title: 'Lis\u00adte N' }]);
      expect(db(x).all('SELECT assignee FROM checklist_items WHERE id = ?', c.id)).toEqual([{ assignee: 'Ni\u00adna' }]);
    }
    for (const x of [w.a, w.n]) expect(refusedHere(x)).toEqual([]);
  }, 300_000);

  it('m1 : un nom de règle avec U+202E reçu d’un autre poste est refusé au rejeu ; un geste légitime de N après lui arrive partout', async () => {
    const w = await world();
    const { one } = await boards(w);
    const pid = one.p.id;
    await settle(w);
    const rule = (await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Règle N', spec: spec(one.b.id) as never })).rules[0]!;
    rewrite(w.n, 'rule.create', (p) => ({ ...p, name: 'Rè\u202egle N' }));
    const after = (await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Légitime après', spec: spec(one.a.id) as never })).rules.find((r) => r.name === 'Légitime après')!;
    await settle(w);
    for (const x of [w.a, w.p]) {
      expect(db(x).all('SELECT name FROM automation_rules WHERE id = ?', rule.id), 'aucune ligne de la règle forgée').toEqual([]);
      expect(db(x).all('SELECT name FROM automation_rules WHERE id = ?', after.id)).toEqual([{ name: 'Légitime après' }]);
    }
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('rule.create');
  }, 300_000);
});
