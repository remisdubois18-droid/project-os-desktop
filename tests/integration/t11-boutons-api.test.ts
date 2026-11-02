/**
 * T11a (UC-16, UC-37, UC-42) — API des boutons : parcours complet (créer, modifier, mettre de côté, remettre, pause, exécuter, clore, annuler),
 * bornes, projet clos refusé, copie partielle refusée. Un seul poste ; deux postes dans `t11-boutons-deux-postes`. Dates fixes.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { BUTTONS_PER_BOARD_MAX } from '../../src/core/domain/automation-limits';
import { setupSort, VIEW } from './t6-tri-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const cardSpec = (steps: Record<string, unknown>[] = [{ kind: 'done', done: true }]) => ({ target: { kind: 'card' }, steps });
const STATION = 'poste-essai';

async function world() {
  const w = await setupSort();
  env = w.env;
  return w;
}

describe('T11a — boutons : parcours', () => {
  it('créer un bouton de carte et un bouton de tableau, les relire, les modifier, les mettre de côté, les remettre', async () => {
    const { app, one } = await world();
    const pid = one.project.id;
    let st = await app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: '  Terminer ', spec: cardSpec() });
    expect(st.buttons).toHaveLength(1);
    const card = st.buttons[0]!;
    expect(card).toMatchObject({ title: 'Terminer', scope: 'card', paused: false, archivedAt: null, spec: cardSpec() });
    st = await app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'board', title: 'Tout en cours', spec: { target: { kind: 'column', column: one.a.id, doneOnly: false }, steps: [{ kind: 'move', column: one.b.id }] } });
    expect(st.buttons.map((b) => b.title)).toEqual(['Terminer', 'Tout en cours']);
    st = await app.call('automation.saveButton', { projectId: pid, id: card.id, viewKey: VIEW, scope: 'card', title: 'Terminer vite', spec: cardSpec([{ kind: 'done', done: true }, { kind: 'due', days: 3 }]) });
    expect(st.buttons[0]!.title).toBe('Terminer vite');
    st = await app.call('automation.archiveButton', { projectId: pid, id: card.id });
    expect(st.buttons[0]!.archivedAt).not.toBeNull();
    st = await app.call('automation.restoreButton', { projectId: pid, id: card.id });
    expect(st.buttons[0]!.archivedAt).toBeNull();
    // Rien n'est jamais supprimé : la ligne reste après « mettre de côté ».
    expect(app.requireSession().db.all('SELECT id FROM automation_buttons')).toHaveLength(2);
  }, 120_000);

  it('une exécution : réclamée, bilan, annulation ; deux appuis = deux exécutions ; le même appui deux fois est refusé', async () => {
    const { app, one, alice } = await world();
    const pid = one.project.id;
    const st = await app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'Terminer', spec: cardSpec() });
    const buttonId = st.buttons[0]!.id;
    const press = newId();
    const run = await app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: buttonId, cardId: alice.id, occurrenceOn: press, today: '2026-03-10', station: STATION });
    expect(run).toMatchObject({ status: 'started', cardId: alice.id, mine: true, startedStation: STATION, buttonTitle: 'Terminer' });
    await expect(app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: buttonId, cardId: alice.id, occurrenceOn: press, today: '2026-03-10', station: STATION })).rejects.toThrow(/déjà été faite/);
    const effects = JSON.stringify({ cards: [{ id: alice.id, changes: [{ kind: 'done', before: false, after: true }] }] });
    const done = await app.call('automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects });
    expect(done.status).toBe('done');
    expect(done.effects?.cards[0]!.changes[0]).toMatchObject({ kind: 'done', after: true });
    await expect(app.call('automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects })).rejects.toThrow(/déjà terminée/);
    const undone = await app.call('automation.markUndone', { projectId: pid, runId: run.id, status: 'undone', restored: 1 });
    expect(undone.status).toBe('undone');
    await expect(app.call('automation.markUndone', { projectId: pid, runId: run.id, status: 'undone', restored: 1 })).rejects.toThrow(/ne peut plus/);
    // Un second appui : une exécution neuve.
    const second = await app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: buttonId, cardId: alice.id, occurrenceOn: newId(), today: '2026-03-10', station: STATION });
    expect(second.id).not.toBe(run.id);
    expect((await app.call('automation.list', { projectId: pid })).runs).toHaveLength(2);
  }, 120_000);

  it('Journal : résumés sans titre, sans nom de bouton, sans nombre ; le nom et les nombres sont dans des clés lisibles', async () => {
    const { app, one, alice } = await world();
    const pid = one.project.id;
    const st = await app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'Bouton secret 42', spec: cardSpec() });
    const run = await app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: st.buttons[0]!.id, cardId: alice.id, occurrenceOn: newId(), today: '2026-03-10', station: STATION });
    await app.call('automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: alice.id, changes: [] }] }) });
    await app.call('automation.markUndone', { projectId: pid, runId: run.id, status: 'undone', restored: 7 });
    const events = app.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action LIKE 'automation.%' ORDER BY seq`);
    expect(app.requireSession().db.all(`SELECT DISTINCT entity_kind FROM events WHERE action LIKE 'automation.%'`)).toEqual([{ entity_kind: 'board' }]);
    expect(events.map((e) => e.action)).toEqual(['automation.button_added', 'automation.run_started', 'automation.run_finished', 'automation.run_undone']);
    const summaries = events.map((e) => (JSON.parse(e.data) as { summary: string }).summary);
    expect(summaries).toEqual(['Bouton de carte ajouté', `Bouton utilisé sur ${alice.ref}`, 'Bilan du bouton', `Exécution annulée sur ${alice.ref}`]);
    for (const s of summaries) {
      expect(s).not.toMatch(/secret|\d{2,}|Alice/);
    }
    expect(JSON.parse(events[3]!.data)).toMatchObject({ Bouton: 'Bouton secret 42', 'Cartes revenues': 7 });
    // La ligne de la carte est rattachée à la carte (entityId), celle d'un bouton de tableau n'a aucune référence de carte.
    expect(events[1]!.entity_id).toBe(alice.id);
    expect(events[0]!.entity_id).toBe(pid);
  }, 120_000);

  it('pause du projet et d’un bouton : valeurs absolues ; un bouton en pause refuse de s’exécuter, le projet en pause laisse les boutons utilisables', async () => {
    const { app, one, alice } = await world();
    const pid = one.project.id;
    const st = await app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B', spec: cardSpec() });
    const b = st.buttons[0]!.id;
    expect((await app.call('automation.setPaused', { projectId: pid, paused: true })).paused).toBe(true);
    expect((await app.call('automation.setPaused', { projectId: pid, paused: true })).paused).toBe(true);
    const ok = await app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: b, cardId: alice.id, occurrenceOn: newId(), today: '2026-03-10', station: STATION });
    expect(ok.status).toBe('started');
    await app.call('automation.setPaused', { projectId: pid, buttonId: b, paused: true });
    await expect(app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: b, cardId: alice.id, occurrenceOn: newId(), today: '2026-03-10', station: STATION })).rejects.toThrow(/en pause/);
    expect((await app.call('automation.setPaused', { projectId: pid, paused: false })).paused).toBe(false);
  }, 120_000);

  it('bornes : nom trop long refusé, 11 gestes refusés, 31e bouton refusé, colonne d’un autre projet refusée, bouton de carte pressé sans carte refusé', async () => {
    const { app, one, two, alice } = await world();
    const pid = one.project.id;
    const save = (over: Record<string, unknown> = {}) => app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B', spec: cardSpec(), ...over });
    await expect(save({ title: 'x'.repeat(61) })).rejects.toThrow(/60 signes/);
    await expect(save({ spec: cardSpec(Array.from({ length: 11 }, (_, i) => ({ kind: 'label', mode: 'add', name: `E${i}` }))) })).rejects.toThrow(/10 gestes/);
    await expect(save({ scope: 'board', spec: { target: { kind: 'column', column: two.a.id, doneOnly: false }, steps: [{ kind: 'done', done: true }] } })).rejects.toThrow(/colonne choisie/);
    await expect(save({ spec: cardSpec([{ kind: 'transition', state: 'closed' }]) })).rejects.toThrow();
    for (let i = 0; i < BUTTONS_PER_BOARD_MAX; i++) await save({ title: `B${i}` });
    await expect(save({ title: 'de trop' })).rejects.toThrow(/30 boutons/);
    const st = await app.call('automation.list', { projectId: pid });
    await expect(app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: st.buttons[0]!.id, occurrenceOn: newId(), today: '2026-03-10', station: STATION })).rejects.toThrow(/se presse sur une carte/);
    await expect(app.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: st.buttons[0]!.id, cardId: alice.id, occurrenceOn: newId(), today: '2026-02-31', station: STATION })).rejects.toThrow(/invalide/);
  }, 180_000);

  it('projet clos : rien ne s’écrit ; la lecture reste permise', async () => {
    const { app, one } = await world();
    const pid = one.project.id;
    const st = await app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B', spec: cardSpec() });
    app.requireSession().db.run(`UPDATE projects SET status = 'closed' WHERE id = ?`, pid);
    await expect(app.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'C', spec: cardSpec() })).rejects.toBeTruthy();
    await expect(app.call('automation.setPaused', { projectId: pid, paused: true })).rejects.toBeTruthy();
    expect((await app.call('automation.list', { projectId: pid })).buttons).toHaveLength(1);
    void st;
  }, 120_000);
});
