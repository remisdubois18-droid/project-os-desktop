/**
 * T11a (UC-37) — « Annuler » : remet les valeurs d'avant, carte par carte, seulement si la carte est encore dans l'état laissé par l'exécution ;
 * une carte déplacée à la main entre-temps n'est pas touchée et la phrase le dit ; une carte créée s'annule en l'archivant, jamais en la supprimant ;
 * un commentaire ajouté ne s'annule pas et le résultat le dit ; archiver s'annule par la restauration. Aucun jour courant.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { undoRun } from '../../src/renderer/features/projects/views/automation-undo';
import { ALL, callOf, context, press, READ, saveButton, setup, VIEW } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const undo = async (w: Awaited<ReturnType<typeof setup>>, runId: string, effects: Parameters<typeof undoRun>[1]['effects']) =>
  undoRun(callOf(w.app), { ctx: await context(w.app, w.projectId), runId, effects, rights: ALL, read: READ });

describe('T11a : annuler une exécution', () => {
  it('rend les valeurs d’avant : colonne, « Terminé », étiquette, échéance, responsable ; la ligne passe à « annulée »', async () => {
    const w = await setup(3);
    env = w.env;
    await w.app.call('items.update', { id: w.items[0]!.id, rev: w.items[0]!.rev, fields: { echeance: '2026-01-05', responsable: 'Paul' } });
    const spec: ButtonSpec = { target: { kind: 'column', column: w.todo, doneOnly: false }, steps: [{ kind: 'move', column: w.fait }, { kind: 'done', done: true }, { kind: 'label', mode: 'add', name: 'Semaine close' }, { kind: 'due', days: 7 }, { kind: 'assignee', who: 'me' }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'B', spec);
    const before = await w.app.call('items.list', { projectId: w.projectId });
    const r = await press(w.app, w.projectId, button, spec, null);
    expect(r.status).toBe('done');
    const out = await undo(w, r.run!.id, r.effects);
    expect(out).toMatchObject({ restored: 3, kept: [], status: 'undone', failure: null });
    const after = await w.app.call('items.list', { projectId: w.projectId });
    for (const i of after) {
      const was = before.find((b) => b.id === i.id)!;
      expect(i.fields.echeance ?? null, i.ref).toBe(was.fields.echeance ?? null);
      expect(i.fields.responsable ?? null, i.ref).toBe(was.fields.responsable ?? null);
    }
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done).toEqual([]);
    expect((await w.app.call('label.get', { projectId: w.projectId })).assignments).toEqual([]);
    const board = await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW });
    expect(board.placements.filter((p) => p.columnId === w.fait)).toEqual([]);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs[0]).toMatchObject({ status: 'undone' });
  }, 300_000);

  it('une carte déplacée à la main entre-temps n’est pas touchée, la phrase le dit ; l’exécution devient « annulée en partie »', async () => {
    const w = await setup(2);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'column', column: w.todo, doneOnly: false }, steps: [{ kind: 'move', column: w.fait }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'B', spec);
    const r = await press(w.app, w.projectId, button, spec, null);
    await w.app.call('board.placeCard', { itemId: w.items[0]!.id, viewKey: VIEW, columnId: w.doing });
    const out = await undo(w, r.run!.id, r.effects);
    expect(out.status).toBe('partly_undone');
    expect(out.restored).toBe(1);
    expect(out.kept).toEqual([{ ref: w.items[0]!.ref, why: 'déplacée à la main depuis : elle reste où elle est' }]);
    const board = await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW });
    expect(board.placements.find((p) => p.itemId === w.items[0]!.id)?.columnId).toBe(w.doing);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs[0]).toMatchObject({ status: 'partly_undone' });
  }, 300_000);

  it('une carte créée par le bouton s’annule en l’archivant — jamais supprimée', async () => {
    const w = await setup(1);
    env = w.env;
    const tpl = await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point', fields: {}, labelNames: [], entries: [] });
    const spec: ButtonSpec = { target: { kind: 'new', template: tpl.id, column: w.doing }, steps: [] };
    const button = await saveButton(w.app, w.projectId, 'board', 'Nouveau', spec);
    const r = await press(w.app, w.projectId, button, spec, null);
    const madeId = r.effects.cards[0]!.id;
    const out = await undo(w, r.run!.id, r.effects);
    expect(out).toMatchObject({ restored: 1, status: 'undone' });
    const made = (await w.app.call('items.list', { projectId: w.projectId })).find((i) => i.id === madeId)!;
    expect(made.deletedAt).toBeNull();
    expect((await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards.map((c) => c.itemId)).toEqual([madeId]);
  }, 300_000);

  it('un commentaire ajouté ne s’annule pas, et le résultat le dit ; archiver s’annule par la restauration', async () => {
    const w = await setup(1);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'card' }, steps: [{ kind: 'comment', text: 'Clos pour la semaine' }, { kind: 'archive' }] };
    const button = await saveButton(w.app, w.projectId, 'card', 'Clore', spec);
    const r = await press(w.app, w.projectId, button, spec, w.items[0]!.id);
    expect(r.status).toBe('done');
    expect((await w.app.call('comment.list', { itemId: w.items[0]!.id })).count).toBe(1);
    const out = await undo(w, r.run!.id, r.effects);
    expect(out).toMatchObject({ restored: 1, commentsLeft: 1, status: 'undone' });
    expect((await w.app.call('comment.list', { itemId: w.items[0]!.id })).count).toBe(1);
    expect((await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards).toEqual([]);
  }, 300_000);

  it('une carte supprimée depuis n’est pas annulée (dit) ; annuler deux fois est refusé par l’état de la ligne', async () => {
    const w = await setup(2);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'column', column: w.todo, doneOnly: false }, steps: [{ kind: 'done', done: true }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'B', spec);
    const r = await press(w.app, w.projectId, button, spec, null);
    await w.app.call('items.delete', { id: w.items[0]!.id, rev: (await w.app.call('items.get', { id: w.items[0]!.id })).rev });
    const out = await undo(w, r.run!.id, r.effects);
    expect(out.kept).toEqual([{ ref: w.items[0]!.ref, why: 'la carte est supprimée' }]);
    expect(out.status).toBe('partly_undone');
    const again = await undo(w, r.run!.id, r.effects);
    expect(again.failure).toMatch(/ne peut plus être annulée/);
  }, 300_000);
});
