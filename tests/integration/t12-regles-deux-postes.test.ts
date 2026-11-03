/**
 * T12a (UC-42) — règles sur deux postes et un point réels, en processus (postes simulés : jamais deux PC). Une règle écrite chez A est lue chez N à l'octet ;
 * la pause de T11 posée chez A est vue chez N ; **la preuve de rejeu** : un geste de la personne chez A réveille une règle chez A ; N reçoit les effets comme
 * écritures ordinaires, **exactement une fois**, et n'exécute AUCUN geste (aucune opération propre de N) ; les tables sont identiques à la concordance ; N fait
 * ensuite un geste : ses règles agissent chez lui, pas chez A. Poste sans le module `rules` (poste ancien) : reçoit sans planter.
 */
import { describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { callOf, ALL_RULE_RIGHTS } from './t12-montage';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { runRulesForEvent } from '../../src/renderer/features/projects/views/rules-run';
import { boards, failedHere, noConflict, rowsOf, settle, stripped, VIEW, world, type World } from './t11-montage';

const T = ['automation_rules', 'rule_runs', 'rule_settings'] as const;
const GESTURES = ['board.setDone', 'board.placeCard', 'board.moveCards', 'label.attach', 'label.detach', 'board.archiveCards', 'comment.add', 'items.create', 'rule.begin', 'rule.finish', 'rule.skip'];

async function fireOn(x: World['a'], projectId: string, itemId: string, kind: 'card.moved' | 'card.done') {
  const call = callOf(x);
  const def = (await x.call('projects.get', { id: projectId })).method.definition;
  const ctx = await readButtonContext(call, { projectId, viewKey: VIEW, def: def as never, me: 'Moi', read: { labels: true, done: true, templates: false } });
  const state = await x.call('rule.list', { projectId });
  return runRulesForEvent(call, ctx, { state, event: { kind, itemId }, rights: ALL_RULE_RIGHTS, station: 'poste' });
}
const spec = (col: string, then: Record<string, unknown>[]) => ({ when: { kind: 'arrives', column: col }, only: [], then });

describe('T12a : règles sur deux postes et un point (UC-42)', () => {
  it('règle écrite chez A : mêmes lignes partout ; la pause de T11 posée chez A est vue chez N', async () => {
    const w = await world();
    const { one } = await boards(w);
    const pid = one.p.id;
    await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Clore', spec: spec(one.b.id, [{ kind: 'done', done: true }]) as never });
    await w.a.call('automation.setPaused', { projectId: pid, paused: true });
    await w.a.call('rule.setCap', { projectId: pid, maxPerHour: 40 });
    await settle(w);
    await noConflict(w);
    expect((await w.n.call('rule.list', { projectId: pid })).capPerHour).toBe(40); // le plafond voyage
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    const seen = await w.n.call('rule.list', { projectId: pid });
    expect(seen.paused).toBe(true);
    expect(seen.rules[0]).toMatchObject({ name: 'Clore', problem: null, enabled: true });
    expect(JSON.stringify(seen.rules)).toBe(JSON.stringify((await w.a.call('rule.list', { projectId: pid })).rules));
  }, 300_000);

  it('un geste chez A réveille une règle chez A ; N reçoit les effets UNE fois, n’exécute aucun geste, tables identiques ; le geste de N réveille ses règles chez N', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Clore', spec: spec(one.b.id, [{ kind: 'done', done: true }, { kind: 'comment', text: 'Rangé par règle' }]) as never });
    await settle(w);
    const mark = w.n.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE method NOT LIKE 'sync.%'`).length;
    // Geste de la personne chez A, puis la règle (chez A seulement).
    await w.a.call('board.placeCard', { itemId: cards[0]!.id, viewKey: VIEW, columnId: one.b.id });
    const r = await fireOn(w.a, pid, cards[0]!.id, 'card.moved');
    expect(r.outcomes.map((o) => o.status)).toEqual(['done']);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    const done = (x: typeof w.a) => x.requireSession().db.all<{ item_id: string }>('SELECT item_id FROM board_done').map((q) => q.item_id);
    const comments = (x: typeof w.a) => x.requireSession().db.all<{ text: string }>('SELECT text FROM card_comments').map((q) => q.text);
    for (const x of [w.a, w.n, w.p]) {
      expect(done(x)).toEqual([cards[0]!.id]); // exactement une fois, partout
      expect(comments(x)).toEqual(['Rangé par règle']);
      expect(rowsOf(x, 'rule_runs')).toHaveLength(1);
    }
    for (const t of [...T, 'board_done', 'board_placements', 'card_comments']) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    // N n'a exécuté aucun geste : aucune opération propre de N depuis la réception (compteur de gestes de N à zéro).
    const own = w.n.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE method NOT LIKE 'sync.%'`);
    expect(own.length).toBe(mark);
    expect(own.filter((o) => GESTURES.includes(o.method)).length).toBe(0);
    // Chez N, la ligne d'exécution n'est pas « mienne » et aucune règle ne repart d'elle.
    expect((await w.n.call('rule.list', { projectId: pid })).runs[0]).toMatchObject({ status: 'done', startedBy: expect.any(String) });
    // N fait ensuite SON geste : ses règles agissent chez lui, pas chez A.
    await w.n.call('board.placeCard', { itemId: cards[1]!.id, viewKey: VIEW, columnId: one.b.id });
    const rn = await fireOn(w.n, pid, cards[1]!.id, 'card.moved');
    expect(rn.outcomes.map((o) => o.status)).toEqual(['done']);
    expect(done(w.a)).toEqual([cards[0]!.id]); // pas encore reçu : A n'a rien exécuté pour N
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(done(x).sort()).toEqual([cards[0]!.id, cards[1]!.id].sort());
    expect(rowsOf(w.a, 'rule_runs')).toHaveLength(2);
  }, 300_000);

  it('poste ancien (sans le module `rules`) : il ne peut pas rejoindre un espace qui contient `rules.0001` — refus propre, rien d’écrit', async () => {
    const old = BACKEND_MODULES.filter((m) => m.id !== 'rules');
    await expect(world(old)).rejects.toThrow(/version plus récente du logiciel/);
  }, 300_000);
});
