/**
 * T5b, étape 5 (UC-16, UC-37) : la création de cartes depuis des lignes collées (`runPaste`, sans React) contre le vrai module,
 * `call` du poste d'essai. Aucun import d'un `.tsx` (piège 2). Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { normalizePaste, PASTE_MAX_LINES } from '../../src/core/domain/board-paste';
import { runPaste, type PasteCall } from '../../src/renderer/features/projects/views/use-paste-cards';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';

const callOf = (app: BackendApp): PasteCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
function failing(app: BackendApp, method: string, afterCalls: number): PasteCall {
  let n = 0;
  const inner = callOf(app);
  return async (m, p) => {
    if (m === method && ++n > afterCalls) throw Object.assign(new Error(`Refus simulé de ${method}`), { code: 'FORBIDDEN' });
    return inner(m, p);
  };
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const project = await app.call('projects.create', { name: 'Tableau', methodKey: 'essai.libre' });
  const cols = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  return { app, project, todo: cols[0]!, doing: cols[1]! };
}
const lines = (text: string): string[] => {
  const r = normalizePaste(text);
  if (!r.ok) throw new Error('refusé');
  return r.lines;
};
const placements = (app: BackendApp, column: string) =>
  app.requireSession().db.all<{ item_id: string }>('SELECT item_id FROM board_placements WHERE column_id = ?', column).map((r) => r.item_id);

describe('coller des lignes : la création contre le vrai module', () => {
  it('50 cartes, dans l’ordre, rangées dans la colonne visée, une ligne de création par carte, aucune étape écrite', async () => {
    const { app, project, doing } = await setup();
    const text = Array.from({ length: PASTE_MAX_LINES }, (_, i) => `- Carte ${String(i + 1).padStart(2, '0')}`).join('\n');
    const seen: number[] = [];
    const out = await runPaste(callOf(app), { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: doing.id, first: false } }, lines(text), () => false, (n) => seen.push(n));
    expect(out).toMatchObject({ stopped: false, failure: null, placed: 50 });
    expect(out.created).toHaveLength(50);
    expect(seen).toHaveLength(50);
    expect(out.created.map((c) => c.title)).toEqual(Array.from({ length: 50 }, (_, i) => `Carte ${String(i + 1).padStart(2, '0')}`));
    expect(new Set(placements(app, doing.id))).toEqual(new Set(out.created.map((c) => c.id)));
    // Ordre de création = ordre des lignes (références croissantes).
    const refs = out.created.map((c) => Number(c.ref.split('-')[1]));
    expect(refs).toEqual([...refs].sort((a, b) => a - b));
    const created = (await app.call('history.list', { projectId: project.id, limit: 300 })).filter((e) => e.action === 'item.created' || e.action === 'created');
    expect(created.length).toBeGreaterThanOrEqual(50);
    // Chaque carte garde l'étape de départ de son type (ici : aucune étape).
    expect(out.created.every((c) => c.state === out.created[0]!.state)).toBe(true);
  });

  it('première colonne : aucune écriture de rangement (la carte y arrive d’elle-même)', async () => {
    const { app, project, todo } = await setup();
    const seen: string[] = [];
    const inner = callOf(app);
    const call: PasteCall = (m, p) => (seen.push(m), inner(m, p));
    const out = await runPaste(call, { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: todo.id, first: true } }, ['a', 'b', 'c'], () => false);
    expect(out.created).toHaveLength(3);
    expect(seen).toEqual(['items.create', 'items.create', 'items.create']);
  });

  it('un arrêt au milieu : les cartes déjà créées restent, les suivantes ne sont pas créées', async () => {
    const { app, project, doing } = await setup();
    let asked = 0;
    const out = await runPaste(callOf(app), { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: doing.id, first: false } }, lines('1\n2\n3\n4\n5\n6'), () => asked++ >= 4);
    expect(out.stopped).toBe(true);
    expect(out.created.map((c) => c.title)).toEqual(['1', '2', '3', '4']);
    expect(placements(app, doing.id)).toHaveLength(4);
    expect((await app.call('items.list', { projectId: project.id })).filter((i) => ['5', '6'].includes(i.title))).toEqual([]);
  });

  it('un échec de création à la 11e ligne : dix cartes existent, la suite s’arrête, la ligne fautive est dite', async () => {
    const { app, project, doing } = await setup();
    const out = await runPaste(failing(app, 'items.create', 10), { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: doing.id, first: false } }, lines(Array.from({ length: 20 }, (_, i) => `L${i + 1}`).join('\n')), () => false);
    expect(out.created).toHaveLength(10);
    expect(out.failure).toMatchObject({ line: 11, stage: 'create' });
    expect(out.failure!.reason).toContain('Refus simulé');
    expect((await app.call('items.list', { projectId: project.id })).filter((i) => /^L\d+$/.test(i.title))).toHaveLength(10);
  });

  it('un échec de rangement : la carte existe dans la première colonne, la suite s’arrête', async () => {
    const { app, project, doing } = await setup();
    const out = await runPaste(failing(app, 'board.placeCard', 2), { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: doing.id, first: false } }, ['a', 'b', 'c', 'd'], () => false);
    expect(out.created.map((c) => c.title)).toEqual(['a', 'b', 'c']);
    expect(out.placed).toBe(2);
    expect(out.failure).toMatchObject({ line: 3, stage: 'place' });
    expect(placements(app, doing.id)).toHaveLength(2);
  });

  it('un projet clos : la première ligne est refusée avec son motif, aucune carte n’est créée', async () => {
    const { app, project, doing } = await setup();
    const p = (await app.call('projects.get', { id: project.id })).project;
    await app.call('projects.close', { id: project.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    const out = await runPaste(callOf(app), { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: doing.id, first: false } }, ['a', 'b'], () => false);
    expect(out.created).toEqual([]);
    expect(out.failure).toMatchObject({ line: 1, stage: 'create' });
    expect(out.failure!.reason.length).toBeGreaterThan(0);
  });

  it('un texte hostile reste un texte : titre enregistré tel quel, rien n’est interprété', async () => {
    const { app, project, doing } = await setup();
    const hostile = ['=2+2', '<img src=x onerror=alert(1)>', 'javascript:alert(1)', '__proto__', '😀'];
    const out = await runPaste(callOf(app), { projectId: project.id, typeKey: 'action', viewKey: VIEW, place: { columnId: doing.id, first: false } }, lines(hostile.join('\n')), () => false);
    expect(out.created.map((c) => c.title)).toEqual(hostile);
  });
});
