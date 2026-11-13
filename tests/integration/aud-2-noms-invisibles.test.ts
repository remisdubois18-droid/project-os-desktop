/**
 * AUD-2 — un nom qui n'a rien de visible (espace sans chasse, caractère de format, remplisseur) n'est pas un nom : refus à
 * l'origine, comme un nom vide, pour un projet, le titre d'un élément, une étiquette et une colonne. Un nom visible entouré de
 * tels signes est gardé tel quel (aucune réécriture).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const BLANKS = ['​', '⁠', '﻿', '­', 'ㅤ', '⠀', ' ​‍ '];
const refusal = async (p: Promise<unknown>): Promise<string | null> => {
  try {
    await p;
    return null;
  } catch (e) {
    return `${(e as { code?: string }).code}`;
  }
};

describe('AUD-2 : noms sans rien de visible', () => {
  it('AUD-7 : projet — création et renommage refusés', async () => {
    const ok = await app.call('projects.create', { name: 'Visible', methodKey: 'builtin.simple' });
    for (const b of BLANKS) {
      expect(await refusal(app.call('projects.create', { name: b, methodKey: 'builtin.simple' })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('projects.update', { id: ok.id, rev: ok.rev, name: b })), JSON.stringify(b)).toBe('VALIDATION');
    }
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Visible']);
    const kept = await app.call('projects.create', { name: '​Bon​', methodKey: 'builtin.simple' });
    expect(kept.name).toBe('​Bon​');
  });

  it('AUD-8 : élément — titre refusé à la création et à la modification', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Visible' });
    for (const b of BLANKS) {
      expect(await refusal(app.call('items.create', { projectId: p.id, typeKey: 'action', title: b })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('items.update', { id: a.id, rev: a.rev, title: b })), JSON.stringify(b)).toBe('VALIDATION');
    }
    expect((await app.call('items.list', { projectId: p.id })).map((i) => i.title)).toEqual(['Visible']);
  });

  it('AUD-9 : étiquette et colonne — nom refusé', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    const lab = await app.call('label.create', { projectId: p.id, name: 'Visible', color: 'rouge' });
    for (const [i, b] of BLANKS.entries()) {
      expect(await refusal(app.call('label.create', { projectId: p.id, name: b, color: 'rouge' })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('label.update', { projectId: p.id, id: lab.labels[0]!.id, name: b })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('board.createColumn', { projectId: p.id, viewKey: 'kanban', label: b, rank: `0000000${i + 1}V` })), JSON.stringify(b)).toBe('VALIDATION');
    }
    expect((await app.call('label.get', { projectId: p.id })).labels.map((l) => l.name)).toEqual(['Visible']);
  });

  it('AUD-11 : liste à cocher — texte d’une case et titre d’une liste refusés', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Visible' });
    const list = await app.call('checklist.addList', { itemId: a.id, title: 'Visible' });
    const c = await app.call('checklist.add', { itemId: a.id, text: 'Visible', listId: list.lists[0]!.id });
    const entry = c.lists[0]!.entries[0]!;
    for (const b of BLANKS) {
      expect(await refusal(app.call('checklist.add', { itemId: a.id, text: b })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('checklist.rename', { id: entry.id, text: b })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('checklist.addList', { itemId: a.id, title: b })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(app.call('checklist.renameList', { id: list.lists[0]!.id, title: b })), JSON.stringify(b)).toBe('VALIDATION');
    }
    const after = await app.call('checklist.list', { itemId: a.id });
    expect(after.lists.map((l) => [l.title, l.entries.map((e) => e.text)])).toEqual([['Visible', ['Visible']]]);
  });

  it('AUD-12 : bouton automatique — titre, étiquette ou responsable sans rien de visible refusés', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    const save = (title: string, step: Record<string, unknown> = { kind: 'done', done: true }) =>
      app.call('automation.saveButton', { projectId: p.id, viewKey: 'kanban', scope: 'card', title, spec: { target: { kind: 'card' }, steps: [step] } });
    await save('Visible');
    for (const b of BLANKS) {
      expect(await refusal(save(b)), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(save('Autre', { kind: 'label', mode: 'add', name: b })), JSON.stringify(b)).toBe('VALIDATION');
      expect(await refusal(save('Autre', { kind: 'assignee', who: 'person', name: b })), JSON.stringify(b)).toBe('VALIDATION');
    }
    expect((await app.call('automation.list', { projectId: p.id })).buttons.map((x) => x.title)).toEqual(['Visible']);
  });

  it('AUD-13 : modèle de tableau — nom sans rien de visible refusé', async () => {
    const content = { columns: [{ name: 'À faire', limit: null }], intake: 0, labels: [], templates: [], cards: [] };
    await app.call('boardmodel.save', { name: 'Visible', content });
    for (const b of BLANKS) expect(await refusal(app.call('boardmodel.save', { name: b, content })), JSON.stringify(b)).toBe('VALIDATION');
    expect((await app.call('boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Visible']);
  });

  it('AUD-13 : modèle de tableau — textes du contenu sans rien de visible refusés', async () => {
    const card = (over: Record<string, unknown>) => ({ column: 0, typeKey: 'action', title: 'Carte', fields: {}, labelNames: [], lists: [], ...over });
    const template = (over: Record<string, unknown>) => ({ typeKey: 'action', title: 'Modèle', fields: {}, labelNames: [], entries: [], ...over });
    const content = (over: Record<string, unknown>) => ({ columns: [{ name: 'À faire', limit: null }], intake: 0, labels: [], templates: [], cards: [], ...over });
    await app.call('boardmodel.save', { name: 'Valide', content: content({ labels: [{ name: 'Bleue', color: 'rouge' }], templates: [template({ entries: ['Case'] })], cards: [card({ lists: [{ title: 'Liste', entries: ['Case'] }] })] }) });
    for (const b of BLANKS) {
      const cases: Record<string, unknown> = {
        'nom d’étiquette': content({ labels: [{ name: b, color: 'rouge' }] }),
        'titre de modèle de carte': content({ templates: [template({ title: b })] }),
        'type de modèle de carte': content({ templates: [template({ typeKey: b })] }),
        'case de modèle de carte': content({ templates: [template({ entries: [b] })] }),
        'titre de carte': content({ cards: [card({ title: b })] }),
        'titre de liste d’une carte': content({ cards: [card({ lists: [{ title: b, entries: [] }] })] }),
        'case de liste d’une carte': content({ cards: [card({ lists: [{ title: 'Liste', entries: [b] }] })] }),
      };
      for (const [what, c] of Object.entries(cases)) expect(await refusal(app.call('boardmodel.save', { name: `X ${what}`, content: c })), `${what} ${JSON.stringify(b)}`).toBe('VALIDATION');
    }
    expect((await app.call('boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Valide']);
  });
});
