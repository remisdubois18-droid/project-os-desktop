/**
 * T6a, opérations forgées (leçon 2) : un déplacement ou une insertion reçu avec des identifiants ou des rangs hostiles est refusé **en
 * entier**, rien n'est écrit, aucune écriture au nom d'un autre projet — **au point (origine)** et **chez un second poste (rejeu)**.
 * Le contrat refuse la forme (identifiant sans forme d'UUID, rang trop long ou hors alphabet, nom avec saut de ligne) ; le service refuse
 * une colonne d'un autre projet ou tableau, même rejouée. Essai écrit dans la même passe que le code.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { replayAsOldPost } from './t4-poste-ancien';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';

async function refused(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    return e as PosError;
  }
  throw new Error('un refus était attendu');
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const mk = async (name: string) => {
    const p = await app.call('projects.create', { name, methodKey: 'essai.libre' });
    const c = (await app.call('board.createColumns', { projectId: p.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] })).columns;
    return { projectId: p.id, ids: c.map((x) => x.id) as [string, string] };
  };
  return { app, one: await mk('Un'), two: await mk('Deux') };
}
const table = (app: BackendApp) => app.requireSession().db.all<{ id: string; project_id: string; label: string; rank: string }>('SELECT id, project_id, label, rank FROM board_columns ORDER BY id');
const events = (app: BackendApp) => app.requireSession().db.all<{ action: string }>("SELECT action FROM events WHERE action LIKE 'board.column%' ORDER BY seq").length;

describe('T6a : déplacements et insertions forgés', () => {
  const hostile = ['', ' ', 'x'.repeat(129), 'é'.repeat(5), '../x', 'a\nb', 'x'.repeat(10_000)];
  it('au point : rang ou identifiant hostile, colonne d’un autre projet : refus en entier, rien d’écrit', async () => {
    const w = await setup();
    const before = JSON.stringify(table(w.app));
    const lines = events(w.app);
    for (const rank of hostile) {
      await refused(w.app.call('board.updateColumn', { projectId: w.one.projectId, id: w.one.ids[0], rank }));
      await refused(w.app.call('board.createColumns', { projectId: w.one.projectId, viewKey: VIEW, columns: [{ label: 'N', rank }] }));
    }
    for (const id of ['', 'pas-un-uuid', 'x'.repeat(10_000), '../x', w.two.ids[0]]) await refused(w.app.call('board.updateColumn', { projectId: w.one.projectId, id, rank: 'zzzz' }));
    await refused(w.app.call('board.createColumns', { projectId: w.one.projectId, viewKey: VIEW, columns: [{ label: 'bon', rank: 'zzzz' }, { label: 'mauvais\nnom', rank: 'zzzz' }] }));
    expect(JSON.stringify(table(w.app))).toBe(before);
    expect(events(w.app)).toBe(lines);
  });
  it('chez un second poste (rejeu) : même refus, la file continue, rien n’est écrit au nom d’un autre projet', async () => {
    const w = await setup();
    const before = JSON.stringify(table(w.app));
    for (const rank of hostile) {
      await refused(replayAsOldPost(w.app, 'board.updateColumn', { projectId: w.one.projectId, id: w.one.ids[0], rank }));
      await refused(replayAsOldPost(w.app, 'board.createColumns', { projectId: w.one.projectId, viewKey: VIEW, columns: [{ label: 'N', rank }] }));
    }
    // Colonne d'un autre projet rejouée sous l'identifiant du premier : introuvable, jamais écrite.
    await refused(replayAsOldPost(w.app, 'board.updateColumn', { projectId: w.one.projectId, id: w.two.ids[0], rank: 'zzzz' }));
    await refused(replayAsOldPost(w.app, 'board.setIntakeColumn', { projectId: w.one.projectId, viewKey: VIEW, columnId: w.two.ids[0], previousId: null, cardIds: [] }));
    expect(JSON.stringify(table(w.app))).toBe(before);
    // Un déplacement valide, rejoué ensuite, passe : le refus des autres n'a rien bloqué.
    await replayAsOldPost(w.app, 'board.updateColumn', { projectId: w.one.projectId, id: w.one.ids[0], rank: '00000009V' });
    expect(table(w.app).find((c) => c.id === w.one.ids[0])!.rank).toBe('00000009V');
  });
});
