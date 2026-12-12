/**
 * BAO-16, lot B (D-274, CH-248 ; UC-16, UC-42) : noms de règles, responsables de case et titres de listes, en espace individuel.
 * À l'origine, U+00AD est refusé (phrases d'aujourd'hui) ; une valeur déjà gardée qui le porte ne bloque pas un autre changement.
 * Échappements seuls (B1).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { TestEnv } from '../helpers/backend';
import { setup, VIEW } from './t11-exec-montage';

const spec = (col: string) => ({ when: { kind: 'arrives', column: col }, only: [], then: [{ kind: 'done', done: true }] });
const db = (x: BackendApp) => x.requireSession().db;
const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

describe('BAO-16, lot B : origine, valeur gardée', () => {
  it('à l’origine, U+00AD refusé dans un nom de règle, un titre de liste et un responsable ; une famille est admise dans un nom de règle', async () => {
    const w = await setup(2);
    envs.push(w.env);
    const pid = w.projectId;
    const cards = w.items;
    const one = { a: { id: w.todo }, b: { id: w.doing } };
    await expect(w.app.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Rè\u00adgle', spec: spec(one.b.id) as never })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le nom d’une règle ne peut pas contenir de caractère de commande, de marque de direction ou de signe invisible.' });
    await expect(w.app.call('checklist.addList', { itemId: cards[0]!.id, title: 'Lis\u00adte' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le titre de la liste contient un caractère qui ne peut pas s’écrire.' });
    const c = (await w.app.call('checklist.add', { itemId: cards[0]!.id, text: 'Case' })).entries[0]!;
    await expect(w.app.call('checklist.setDetails', { id: c.id, assignee: 'Ca\u00admille', dueOn: null })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le nom du responsable contient un caractère qui ne peut pas s’écrire.' });
    const family = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
    await w.app.call('rule.create', { projectId: pid, viewKey: VIEW, name: `Équipe ${family}`, spec: spec(one.b.id) as never });
    expect(db(w.app).all('SELECT name FROM automation_rules')).toEqual([{ name: `Équipe ${family}` }]);
  }, 300_000);

  it('valeur gardée avec U+00AD (écrite en base) : la règle change, l’échéance change, la liste se renomme ailleurs, sans refus', async () => {
    const w = await setup(2);
    envs.push(w.env);
    const pid = w.projectId;
    const cards = w.items;
    const one = { a: { id: w.todo }, b: { id: w.doing } };
    const rule = (await w.app.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Règle', spec: spec(one.b.id) as never })).rules[0]!;
    db(w.app).run('UPDATE automation_rules SET name = ? WHERE id = ?', 'Rè\u00adgle', rule.id);
    await w.app.call('rule.update', { projectId: pid, id: rule.id, name: 'Rè\u00adgle', spec: spec(one.a.id) as never });
    expect(db(w.app).get<{ name: string; spec: string }>('SELECT name, spec FROM automation_rules WHERE id = ?', rule.id)).toMatchObject({ name: 'Rè\u00adgle' });
    expect(db(w.app).get<{ spec: string }>('SELECT spec FROM automation_rules WHERE id = ?', rule.id)!.spec).toContain(one.a.id);
    const c = (await w.app.call('checklist.add', { itemId: cards[0]!.id, text: 'Case' })).entries[0]!;
    await w.app.call('checklist.setDetails', { id: c.id, assignee: 'Camille', dueOn: null });
    db(w.app).run('UPDATE checklist_items SET assignee = ? WHERE id = ?', 'Ca\u00admille', c.id);
    await w.app.call('checklist.setDetails', { id: c.id, assignee: 'Ca\u00admille', dueOn: '2026-05-01' });
    expect(db(w.app).get('SELECT assignee, due_on FROM checklist_items WHERE id = ?', c.id)).toEqual({ assignee: 'Ca\u00admille', due_on: '2026-05-01' });
    // Un autre responsable avec U+00AD, lui, reste refusé.
    await expect(w.app.call('checklist.setDetails', { id: c.id, assignee: 'Ni\u00adna', dueOn: '2026-05-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const list = (await w.app.call('checklist.addList', { itemId: cards[1]!.id, title: 'Liste' })).lists.at(-1)!;
    db(w.app).run('UPDATE checklist_lists SET title = ? WHERE id = ?', 'Lis\u00adte', list.id);
    await w.app.call('checklist.renameList', { id: list.id, title: 'Lis\u00adte' });
    await expect(w.app.call('checklist.renameList', { id: list.id, title: 'Autre\u00adliste' })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 300_000);
});
