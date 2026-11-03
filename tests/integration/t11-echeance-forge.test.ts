/**
 * T11b (UC-42, leçon L2) — opérations forgées de l'échéance qui se répète, reçues par le point puis par les postes : refusées **en entier**, sans
 * arrêter la file, rien d'écrit nulle part. Même harnais que `t11-boutons-forge`. Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { runDueRepeat, type DueRights } from '../../src/renderer/features/projects/views/automation-due';
import { callOf, context } from './t11-exec-montage';
import { boards, cardSpec, failedHere, forge, opsOf, refusedHere, rowsOf, settle, VIEW, world } from './t11-montage';

const T = ['automation_buttons', 'automation_settings', 'automation_runs', 'automation_due_repeats', 'automation_due_occurrences'] as const;
const snapshot = (x: Parameters<typeof rowsOf>[0]) => T.map((t) => rowsOf(x, t));
const RIGHTS: DueRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, archive: true, press: true };
const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;

describe('T11b : opérations forgées reçues (leçon L2)', () => {
  it('série ou carte d’un autre projet, date hostile, carte suivante étrangère, règle hostile : refusées en entier', async () => {
    const w = await world();
    const { one, two, cards, foreign } = await boards(w);
    const pid = one.p.id;
    // Une date à chaque carte (poste A), une répétition sur chaque projet.
    const dated = async (id: string, day: string) => {
      const it = await w.a.call('items.get', { id });
      await w.a.call('items.update', { id, rev: it.rev, fields: { echeance: day } });
    };
    await dated(cards[0]!.id, '2026-03-10');
    await dated(cards[1]!.id, '2026-03-12');
    await dated(foreign.id, '2026-03-11');
    await settle(w);
    const series2 = (await w.a.call('automation.setDueRepeat', { projectId: two.p.id, itemId: foreign.id, rule: RULE })).dueRepeats[0]!.series;
    // Poste N : un parcours légitime (règle, bouton, exécution de bouton, avance complète) : donne à N une opération légitime de chaque méthode à imiter.
    const state = await w.n.call('automation.setDueRepeat', { projectId: pid, itemId: cards[0]!.id, rule: RULE });
    const series1 = state.dueRepeats[0]!.series;
    const btn = (await w.n.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B1', spec: cardSpec() })).buttons[0]!;
    const brun = await w.n.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: btn.id, cardId: cards[1]!.id, occurrenceOn: newId(), today: '2026-03-10', station: 'poste-N' });
    await w.n.call('automation.finishRun', { projectId: pid, runId: brun.id, status: 'done', effects: '{"cards":[]}' });
    await w.n.call('automation.markUndone', { projectId: pid, runId: brun.id, status: 'undone', restored: 0 });
    await w.n.call('board.setDone', { itemId: cards[0]!.id, done: true });
    const ran = await runDueRepeat(callOf(w.n), { ctx: await context(w.n, pid), item: await w.n.call('items.get', { id: cards[0]!.id }), series: series1, rule: RULE, today: '2026-03-10', station: 'poste-N', rights: RIGHTS });
    expect(ran).toMatchObject({ status: 'done' });
    // Une seconde avance commencée et non terminée (ligne « démarrée ») : c'est contre elle que les bilans forgés sont essayés.
    const series3 = (await w.n.call('automation.setDueRepeat', { projectId: pid, itemId: cards[1]!.id, rule: RULE })).dueRepeats.find((r) => r.cardId === cards[1]!.id)!.series;
    await w.n.call('board.setDone', { itemId: cards[1]!.id, done: true });
    const open = await w.n.call('automation.beginRun', { projectId: pid, sourceKind: 'due', sourceId: series3, cardId: cards[1]!.id, occurrenceOn: '2026-03-12', today: '2026-03-12', station: 'poste-N' });
    await settle(w);
    const before = snapshot(w.p);
    const tpl = (m: string) => opsOf(w.n, m).at(-1)!;
    const begin = { projectId: pid, sourceKind: 'due', sourceId: series1, cardId: cards[0]!.id, occurrenceOn: '2026-03-10', today: '2026-03-10', station: 'poste-N' };
    const finish = { projectId: pid, runId: brun.id, status: 'done', effects: '{"cards":[]}' };
    const set = { projectId: pid, itemId: cards[1]!.id, rule: RULE };
    const legit = { unit: 'week', every: 2, anchorDay: 12 } as const;
    const forgeries: [string, string, unknown][] = [
      ['f-begin-serie-etrangere', 'automation.beginRun', { ...begin, sourceId: series2, occurrenceOn: '2026-04-11' }],
      ['f-begin-carte-etrangere', 'automation.beginRun', { ...begin, cardId: foreign.id, occurrenceOn: '2026-04-11' }],
      ['f-begin-projet-etranger', 'automation.beginRun', { ...begin, projectId: two.p.id }],
      ['f-begin-date-31-fevrier', 'automation.beginRun', { ...begin, occurrenceOn: '2026-02-31' }],
      ['f-begin-date-forme', 'automation.beginRun', { ...begin, occurrenceOn: '10/03/2026' }],
      ['f-begin-identifiant-comme-date', 'automation.beginRun', { ...begin, occurrenceOn: newId() }],
      ['f-begin-serie-inconnue', 'automation.beginRun', { ...begin, sourceId: newId() }],
      ['f-begin-sans-carte', 'automation.beginRun', { ...begin, cardId: undefined, occurrenceOn: '2026-04-12' }],
      ['f-begin-chemin', 'automation.beginRun', { ...begin, cardId: '../x', occurrenceOn: '2026-04-12' }],
      ['f-finish-suivante-etrangere', 'automation.finishRun', { ...finish, runId: open.id, nextCard: foreign.id }],
      ['f-finish-suivante-forme', 'automation.finishRun', { ...finish, runId: open.id, nextCard: '../x' }],
      ['f-finish-suivante-est-la-rangee', 'automation.finishRun', { ...finish, runId: open.id, nextCard: cards[1]!.id }],
      ['f-finish-suivante-inconnue', 'automation.finishRun', { ...finish, runId: open.id, nextCard: newId() }],
      ['f-finish-bilan-etranger', 'automation.finishRun', { ...finish, runId: open.id, effects: JSON.stringify({ cards: [{ id: foreign.id, changes: [] }] }) }],
      ['f-finish-deja-fini', 'automation.finishRun', { ...finish, runId: ran.run!.id, nextCard: cards[1]!.id }],
      ['f-finish-suivante-sur-un-bouton', 'automation.finishRun', { ...finish, nextCard: cards[1]!.id }],
      ['f-undo-serie-autre-projet', 'automation.markUndone', { projectId: two.p.id, runId: ran.run!.id, status: 'undone', restored: 1 }],
      ['f-rule-carte-etrangere', 'automation.setDueRepeat', { ...set, itemId: foreign.id }],
      ['f-rule-projet-etranger', 'automation.setDueRepeat', { ...set, projectId: two.p.id }],
      ['f-rule-unite', 'automation.setDueRepeat', { ...set, rule: { unit: 'year', every: 1, anchorDay: 10 } }],
      ['f-rule-nombre-zero', 'automation.setDueRepeat', { ...set, rule: { unit: 'day', every: 0, anchorDay: 10 } }],
      ['f-rule-nombre-immense', 'automation.setDueRepeat', { ...set, rule: { unit: 'day', every: 99999, anchorDay: 10 } }],
      ['f-rule-ancrage', 'automation.setDueRepeat', { ...set, rule: { unit: 'month', every: 1, anchorDay: 45 } }],
      ['f-rule-cle-en-trop', 'automation.setDueRepeat', { ...set, rule: { unit: 'day', every: 1, anchorDay: 1, script: 'x' } }],
      ['f-rule-identifiant', 'automation.setDueRepeat', { ...set, itemId: 'pas-un-identifiant' }],
    ];
    for (const [id, method, params] of forgeries) {
      forge(w.n, tpl(method), id, params);
      // Une création forgée porte un identifiant imposé NEUF (sinon elle serait refusée pour cause de clé déjà prise, et l'essai ne prouverait pas la garde).
      if (method === 'automation.setDueRepeat') w.n.requireSession().db.run('UPDATE sync_ops SET created_ids = ? WHERE id = ?', JSON.stringify([newId()]), id);
    }
    // La file continue : un geste légitime après les forgeries arrive partout.
    await w.n.call('automation.setDueRepeat', { projectId: pid, itemId: cards[1]!.id, rule: legit });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(rowsOf(x, 'automation_due_repeats').filter((r) => r.project_id === pid).map((r) => r.series).sort(), 'aucune série forgée').toHaveLength(2);
      expect(rowsOf(x, 'automation_due_repeats').find((r) => r.series === series2)?.target_card).toBe(foreign.id);
      expect(rowsOf(x, 'automation_due_occurrences')).toHaveLength(1);
      expect(rowsOf(x, 'automation_runs').filter((r) => r.source_kind === 'due')).toHaveLength(2);
    }
    // Rien d'autre n'a bougé que la ligne légitime ajoutée après les forgeries (la cadence de la seconde carte, changée par N).
    const after = snapshot(w.p);
    expect(after[0]).toEqual(before[0]);
    expect(after[1]).toEqual(before[1]);
    expect(after[2]).toEqual(before[2]);
    expect(after[4]).toEqual(before[4]);
    expect(after[3]!.filter((r) => r.target_card !== cards[1]!.id)).toEqual(before[3]!.filter((r) => r.target_card !== cards[1]!.id));
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method.startsWith('automation.')).toBe(true);
  }, 600_000);
});
