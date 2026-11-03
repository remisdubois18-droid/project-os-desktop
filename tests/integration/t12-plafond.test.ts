/**
 * T12b (D-112) — plafond d'actions de règles par heure et par projet, réglable de 10 à 500 : à la limite exacte, à la limite plus un, après une heure et une
 * milliseconde ; plafond abaissé sous le compte courant ; 50 gestes de la personne avec un plafond de 10 : 10 exécutions, une seule ligne de plafond, les gestes
 * complets continuent, les cartes sautées ne sont jamais retentées ; plafond hors bornes, forme hostile ou d'un autre projet : refusé en entier. Horloge injectée.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { RuleSpec } from '../../src/core/domain/automation-rules';
import { addRule, doneIds, eventsOf, fire, runsOf, setup, T0, type RulesWorld } from './t12-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const done: RuleSpec = { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] };

describe('T12b : plafond réglable', () => {
  it('valeur au départ : 100 ; régler 10, 500 ; hors bornes refusé (9, 501, 10,5, texte) ; valeur absolue ; une ligne au Journal sans nombre', async () => {
    w = await setup(1);
    expect((await w.app.call('rule.list', { projectId: w.projectId })).capPerHour).toBe(100);
    for (const n of [10, 500, 10, 37]) expect((await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: n })).capPerHour).toBe(n);
    for (const bad of [9, 501, 0, -5, 10.5, '30', null, NaN] as number[]) await expect(w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: bad })).rejects.toBeTruthy();
    expect((await w.app.call('rule.list', { projectId: w.projectId })).capPerHour).toBe(37);
    const lines = eventsOf(w.app, 'rules.cap_set');
    expect(lines).toHaveLength(4);
    for (const l of lines) expect(JSON.parse(l.data)).toEqual({ summary: 'Plafond des règles réglé' });
  }, 300_000);

  it('à la limite exacte, à la limite plus un, après une heure et une milliseconde (plafond de 10)', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', done);
    await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 10 });
    const begin = () => w!.app.call('rule.begin', { projectId: w!.projectId, ruleId: id, cardId: w!.items[0]!.id, station: 'p' });
    for (let i = 0; i < 9; i++) await begin();
    await begin(); // la 10e passe
    await expect(begin()).rejects.toMatchObject({ code: 'CONFLICT' }); // la 11e est refusée
    w.clock.t = T0 + 3_599_999; // 59 min 59,999 s plus tard : les exécutions sont encore dans l'heure
    await expect(begin()).rejects.toMatchObject({ code: 'CONFLICT' });
    w.clock.t = T0 + 3_600_001; // une heure et une milliseconde : elles sont sorties de l'heure glissante
    await begin();
    expect((await w.app.call('rule.list', { projectId: w.projectId })).usedInHour).toBe(1);
  }, 300_000);

  it('plafond abaissé sous le compte courant : plus aucune règle jusqu’à ce que l’heure glisse ; relevé, ça reprend', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', done);
    for (let i = 0; i < 30; i++) await w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' });
    await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 10 });
    const st = await w.app.call('rule.list', { projectId: w.projectId });
    expect([st.capPerHour, st.usedInHour]).toEqual([10, 30]);
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 500 });
    await w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' });
  }, 300_000);

  it('50 gestes de la personne, plafond 10 : 10 exécutions, 40 sautées « plafond », UNE seule ligne de plafond, tous les gestes aboutissent, rien n’est retenté', async () => {
    w = await setup(50);
    await addRule(w.app, w.projectId, 'Coche', { when: { kind: 'arrives', column: w.fait }, only: [], then: [{ kind: 'done', done: true }] });
    await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 10 });
    for (const item of w.items) {
      await w.app.call('board.placeCard', { itemId: item.id, viewKey: 'kanban', columnId: w.fait }); // le geste de la personne, toujours complet
      await fire(w, { kind: 'card.moved', itemId: item.id });
    }
    const board = await w.app.call('board.get', { projectId: w.projectId, viewKey: 'kanban' });
    expect(board.placements.filter((p) => p.columnId === w!.fait)).toHaveLength(50); // les 50 gestes ont abouti
    const runs = runsOf(w.app);
    expect(runs.filter((r) => r.status === 'done')).toHaveLength(10);
    expect(runs.filter((r) => r.status === 'skipped' && r.reason === 'cap')).toHaveLength(40);
    expect(await doneIds(w)).toHaveLength(10);
    expect(eventsOf(w.app, 'rules.cap')).toHaveLength(1);
    // Les cartes sautées ne sont jamais retentées plus tard : un nouveau geste de la personne, plus tard, est un nouvel événement.
    const before = runsOf(w.app).length;
    await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    expect(runsOf(w.app).length).toBe(before);
    const st = await w.app.call('rule.list', { projectId: w.projectId });
    expect([st.usedInHour, st.skippedInHour, st.capPerHour]).toEqual([10, 40, 10]);
  }, 600_000);

  it('formes hostiles et projet étranger : refusés en entier, rien d’écrit', async () => {
    w = await setup(1);
    const other = await w.app.call('projects.create', { name: 'Autre', methodKey: 'essai.libre' });
    await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 77 });
    const before = JSON.stringify(w.app.requireSession().db.all('SELECT * FROM rule_settings ORDER BY project_id'));
    await expect(w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 77, extra: 1 } as never)).rejects.toBeTruthy();
    await expect(w.app.call('rule.setCap', { projectId: '../x', maxPerHour: 77 } as never)).rejects.toBeTruthy();
    await expect(w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: [77] } as never)).rejects.toBeTruthy();
    expect(JSON.stringify(w.app.requireSession().db.all('SELECT * FROM rule_settings ORDER BY project_id'))).toBe(before);
    // le plafond d'un projet n'est pas celui d'un autre
    expect((await w.app.call('rule.list', { projectId: other.id })).capPerHour).toBe(100);
    expect((await w.app.call('rule.list', { projectId: w.projectId })).capPerHour).toBe(77);
  }, 300_000);

  it('un plafond hors bornes reçu d’un fichier se lit « 100 » : jamais un plafond de 0 ou de 10 000', async () => {
    w = await setup(1);
    w.app.requireSession().db.run('INSERT INTO rule_settings (project_id, max_runs_per_hour, updated_at, updated_by) VALUES (?, 0, ?, ?)', w.projectId, '2026-03-10T12:00:00.000Z', 'x');
    expect((await w.app.call('rule.list', { projectId: w.projectId })).capPerHour).toBe(100);
    w.app.requireSession().db.run('UPDATE rule_settings SET max_runs_per_hour = 10000');
    expect((await w.app.call('rule.list', { projectId: w.projectId })).capPerHour).toBe(100);
  }, 300_000);
});
