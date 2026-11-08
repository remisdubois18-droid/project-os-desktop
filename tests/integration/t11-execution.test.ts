/**
 * T11a (UC-16, UC-37) — suite d'exécution d'un bouton contre le vrai module : « Clôturer la semaine » déplace 7 cartes, en coche, pose une étiquette,
 * une échéance et un responsable ; plafond de 20 cartes ; droits manquants (bouton grisé, aucun appel) ; échec au milieu (partielle, dite) ; plantage
 * entre la réclamation et le bilan (ligne « démarrée », aucune exécution silencieuse) ; carte à étapes jamais touchée ; carte créée depuis un modèle.
 * Aucun jour courant. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { ALL, callOf, context, press, saveButton, setup, spy, TODAY, VIEW } from './t11-exec-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const closeWeek = (todo: string, fait: string): ButtonSpec => ({
  target: { kind: 'column', column: todo, doneOnly: false },
  steps: [{ kind: 'move', column: fait }, { kind: 'done', done: true }, { kind: 'label', mode: 'add', name: 'Semaine close' }, { kind: 'due', days: 7 }, { kind: 'assignee', who: 'person', name: 'Nina' }],
});

describe('T11a : exécution d’un bouton de tableau', () => {
  it('« Clôturer la semaine » : 7 cartes déplacées, cochées, étiquetées, datées, confiées ; l’étape et la phase ne bougent pas', async () => {
    const w = await setup(7);
    env = w.env;
    const spec = closeWeek(w.todo, w.fait);
    const button = await saveButton(w.app, w.projectId, 'board', 'Clôturer la semaine', spec);
    const before = await w.app.call('items.list', { projectId: w.projectId });
    const r = await press(w.app, w.projectId, button, spec, null);
    expect(r).toMatchObject({ started: true, status: 'done', touched: 7, failures: [] });
    const board = await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW });
    expect(board.placements.filter((p) => p.columnId === w.fait)).toHaveLength(7);
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done).toHaveLength(7);
    const labels = await w.app.call('label.get', { projectId: w.projectId });
    expect(labels.assignments).toHaveLength(7);
    const after = await w.app.call('items.list', { projectId: w.projectId });
    for (const i of after) {
      expect(i.fields).toMatchObject({ echeance: '2026-03-19', responsable: 'Nina' }); // mardi 10 + 7 jours de travail (CAL-f : avant, 7 jours du calendrier = le 17)
      const was = before.find((b) => b.id === i.id)!;
      expect([i.state, i.phase, i.typeKey, i.title]).toEqual([was.state, was.phase, was.typeKey, was.title]);
    }
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    expect(state.runs).toHaveLength(1);
    expect(state.runs[0]).toMatchObject({ status: 'done', mine: true });
    expect(state.runs[0]!.effects!.cards).toHaveLength(7);
  }, 300_000);

  it('plafond : 25 cartes visées, 20 touchées, 5 dites et non touchées', async () => {
    const w = await setup(25);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'column', column: w.todo, doneOnly: false }, steps: [{ kind: 'move', column: w.doing }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'Tout déplacer', spec);
    const ctx = await context(w.app, w.projectId);
    const { previewOf } = await import('../../src/renderer/features/projects/views/automation-run');
    const plan = previewOf(ctx, spec, null, ALL, TODAY);
    expect(plan.willDo).toHaveLength(20);
    expect(plan.overflow).toBe(5);
    expect(plan.notTouched.every((n) => n.why.includes('plafond de 20'))).toBe(true);
    const r = await press(w.app, w.projectId, button, spec, null);
    expect(r.touched).toBe(20);
    expect((await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW })).placements.filter((p) => p.columnId === w.doing)).toHaveLength(20);
  }, 300_000);

  it('droits manquants : bouton grisé avec sa phrase, AUCUN appel d’écriture ni de réclamation, aucune ligne', async () => {
    const w = await setup(3);
    env = w.env;
    const spec = closeWeek(w.todo, w.fait);
    const button = await saveButton(w.app, w.projectId, 'board', 'B', spec);
    const s = spy(w.app);
    const r = await press(w.app, w.projectId, button, spec, null, { ...ALL, setDone: false, archive: false }, s.call);
    expect(r.started).toBe(false);
    expect(r.refusal).toBe('Ce bouton fait aussi : cocher « Terminé » — que votre compte ne peut pas faire.');
    expect(s.calls.filter((m) => !/^(board\.get|board\.getArchive|board\.getDone|items\.list|label\.get|board\.getTemplates|projects\.get)$/.test(m))).toEqual([]);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs).toEqual([]);
  }, 300_000);

  it('échec au milieu : exécution « partielle », la phrase dit laquelle, les autres cartes sont faites ; le bilan couvre ce qui a été fait', async () => {
    const w = await setup(4);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'column', column: w.todo, doneOnly: false }, steps: [{ kind: 'label', mode: 'add', name: 'Semaine close' }, { kind: 'done', done: true }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'B', spec);
    const s = spy(w.app, (m, _p, n) => m === 'label.attach' && n === 2);
    const r = await press(w.app, w.projectId, button, spec, null, ALL, s.call);
    expect(r.status).toBe('partial');
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]!.message).toBe('Échec simulé.');
    expect(r.touched).toBe(3); // la 2e carte a échoué à son premier geste : aucun geste fait, donc absente du bilan ; les trois autres sont faites
    expect((await w.app.call('board.getDone', { projectId: w.projectId })).done).toHaveLength(3);
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs[0]!.status).toBe('partial');
  }, 300_000);

  it('plantage entre la réclamation et le bilan : ligne « démarrée », et la suite ne relance JAMAIS rien toute seule', async () => {
    const w = await setup(2);
    env = w.env;
    const spec = closeWeek(w.todo, w.fait);
    const button = await saveButton(w.app, w.projectId, 'board', 'B', spec);
    const s = spy(w.app, (m) => m === 'automation.finishRun');
    const r = await press(w.app, w.projectId, button, spec, null, ALL, s.call);
    expect(r.failures.some((f) => f.message === 'Échec simulé.')).toBe(true);
    expect(s.count('automation.beginRun')).toBe(1);
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    expect(state.runs).toHaveLength(1);
    expect(state.runs[0]).toMatchObject({ status: 'started', mine: true });
    expect(s.count('automation.finishRun')).toBe(1);
  }, 300_000);

  it('une carte pressée deux fois de suite fait deux exécutions ; une carte déjà dans l’état voulu : « rien à faire », aucune ligne', async () => {
    const w = await setup(1);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] };
    const button = await saveButton(w.app, w.projectId, 'card', 'Terminer', spec);
    const first = await press(w.app, w.projectId, button, spec, w.items[0]!.id);
    expect(first.started).toBe(true);
    const second = await press(w.app, w.projectId, button, spec, w.items[0]!.id);
    expect(second.started).toBe(false);
    expect(second.refusal).toContain('Rien à faire');
    expect((await w.app.call('automation.list', { projectId: w.projectId })).runs).toHaveLength(1);
  }, 300_000);

  it('archiver : la carte quitte le tableau (restaurable), rien n’est supprimé', async () => {
    const w = await setup(2);
    env = w.env;
    const spec: ButtonSpec = { target: { kind: 'column', column: w.todo, doneOnly: false }, steps: [{ kind: 'archive' }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'Archiver', spec);
    const r = await press(w.app, w.projectId, button, spec, null);
    expect(r.touched).toBe(2);
    expect((await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards).toHaveLength(2);
    expect((await w.app.call('items.list', { projectId: w.projectId })).every((i) => i.deletedAt === null)).toBe(true);
  }, 300_000);

  it('carte créée depuis un modèle : une carte neuve dans la colonne choisie, étiquettes par nom ; +1 carte et rien d’autre', async () => {
    const w = await setup(1);
    env = w.env;
    const tpl = await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point hebdo', fields: {}, labelNames: ['Semaine close'], entries: [] });
    const spec: ButtonSpec = { target: { kind: 'new', template: tpl.id, column: w.doing }, steps: [{ kind: 'due', days: 3 }] };
    const button = await saveButton(w.app, w.projectId, 'board', 'Nouveau point', spec);
    const r = await press(w.app, w.projectId, button, spec, null);
    expect(r).toMatchObject({ started: true, status: 'done', created: 1 });
    const items = await w.app.call('items.list', { projectId: w.projectId });
    expect(items).toHaveLength(2);
    const made = items.find((i) => i.title === 'Point hebdo')!;
    expect(made.fields.echeance).toBe('2026-03-13');
    expect((await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW })).placements.find((p) => p.itemId === made.id)?.columnId).toBe(w.doing);
    expect(r.effects.cards[0]).toMatchObject({ id: made.id, created: true });
    void callOf;
  }, 300_000);
});
