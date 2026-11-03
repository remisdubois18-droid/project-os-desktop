/**
 * T12c (UC-42) — règles d'échéance sur deux postes et un point réels, en processus (postes simulés : jamais deux PC). Un tour fait chez A : N reçoit les effets
 * **exactement une fois** comme écritures ordinaires, les marques `rule_fired` identiques à l'octet à la concordance, **aucun geste chez N** ; N rouvre le même
 * jour : rien (la marque tient, aucune réclamation). Un jour de plus, N fait SON tour : ses règles agissent chez lui, A reçoit. Opérations forgées reçues :
 * refusées en entier. Deux postes qui font leur tour AVANT de se recevoir : les marques convergent vers une seule (limite dite pour les actions non
 * idempotentes, comme T11). Horloge injectée : 2026-03-10, jamais le jour courant.
 */
import { describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { runDueTour } from '../../src/renderer/features/projects/views/rules-due';
import { callOf, defOf } from './t11-exec-montage';
import { boards, failedHere, forge, noConflict, opsOf, refusedHere, rowsOf, settle, stripped, VIEW, world, type World } from './t11-montage';
import { T0 } from './t12-montage';

const TODAY = '2026-03-10';
const DAY = (n: number) => new Date(Date.parse(`${TODAY}T12:00:00.000Z`) + n * 86_400_000).toISOString().slice(0, 10);
const GESTURES = ['board.setDone', 'board.placeCard', 'board.moveCards', 'label.attach', 'label.detach', 'board.archiveCards', 'comment.add', 'items.create', 'rule.begin', 'rule.finish', 'rule.skip', 'rule.claimFired'];
const TABLES = ['automation_rules', 'rule_fired', 'rule_runs', 'rule_settings', 'label_assignments'] as const;

async function tourOn(x: World['a'], projectId: string, day: string, call = callOf(x)) {
  return runDueTour({ call, ok: () => true, solo: false, isLent: async () => false, projectId, viewKey: VIEW, def: (await defOf(x, projectId)) as never, writable: true, today: day, station: 'poste' });
}
async function seed(w: World) {
  const { one, two, cards, foreign } = await boards(w);
  const pid = one.p.id;
  const rev = async (id: string) => (await w.a.call('items.get', { id })).rev;
  await w.a.call('items.update', { id: cards[0]!.id, rev: await rev(cards[0]!.id), fields: { echeance: TODAY } });
  await w.a.call('items.update', { id: cards[1]!.id, rev: await rev(cards[1]!.id), fields: { echeance: DAY(1) } });
  await w.a.call('items.update', { id: foreign.id, rev: await rev(foreign.id), fields: { echeance: TODAY } });
  const urgent = (await w.a.call('label.create', { projectId: pid, name: 'Urgent', color: 'rouge' })).labels.find((l) => l.name === 'Urgent')!.id;
  const today = (await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Aujourd’hui', spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'label', mode: 'add', label: urgent }, { kind: 'comment', text: 'Pour aujourd’hui' }] } as never })).rules[0]!;
  await settle(w);
  return { pid, one, two, cards, foreign, urgent, today };
}
const commentsOf = (x: World['a']) => x.requireSession().db.all<{ item_id: string; text: string }>('SELECT item_id, text FROM card_comments ORDER BY rowid');
const ownOps = (x: World['a']) => x.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE method NOT LIKE 'sync.%'`);

describe('T12c : règles d’échéance sur deux postes et un point (UC-42)', () => {
  it('tour fait chez A, reçu chez N : effets exactement une fois, marques identiques, aucun geste chez N ; N rouvre le même jour : rien', async () => {
    const w = await world(BACKEND_MODULES, () => new Date(T0));
    const { pid, cards, urgent } = await seed(w);
    const r = await tourOn(w.a, pid, TODAY);
    expect(r).toEqual({ lines: ['Une règle d’échéance a agi sur 1 carte.'], wrote: true });
    const mark = ownOps(w.n).length;
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const x of [w.a, w.n, w.p]) {
      expect(commentsOf(x)).toEqual([{ item_id: cards[0]!.id, text: 'Pour aujourd’hui' }]); // exactement une fois, partout
      expect(rowsOf(x, 'rule_fired')).toHaveLength(1);
      expect(rowsOf(x, 'rule_runs')).toHaveLength(1);
      expect(rowsOf(x, 'label_assignments').filter((a) => a.label_id === urgent)).toHaveLength(1);
    }
    for (const t of TABLES) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    // N n'a rien exécuté : compteur d'opérations propres de N inchangé depuis la réception, aucun geste.
    expect(ownOps(w.n).length).toBe(mark);
    expect(ownOps(w.n).filter((o) => GESTURES.includes(o.method))).toEqual([]);
    // N « rouvre » le même jour : il lit les marques reçues, ne réclame rien, n'appelle aucun geste.
    const calls: string[] = [];
    const spyCall = (m: string, p: unknown) => {
      calls.push(m);
      return callOf(w.n)(m, p);
    };
    expect(await tourOn(w.n, pid, TODAY, spyCall)).toEqual({ lines: [], wrote: false });
    expect(calls.filter((m) => GESTURES.includes(m))).toEqual([]);
    expect(ownOps(w.n).length).toBe(mark);
    // A aussi : le même jour, rien de plus.
    expect(await tourOn(w.a, pid, TODAY)).toEqual({ lines: [], wrote: false });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(rowsOf(x, 'rule_runs')).toHaveLength(1);
  }, 600_000);

  it('le lendemain, N fait SON tour : la carte de demain reçoit la règle chez N ; A la reçoit une fois et n’exécute rien', async () => {
    const w = await world(BACKEND_MODULES, () => new Date(T0));
    const { pid, cards } = await seed(w);
    await tourOn(w.a, pid, TODAY);
    await settle(w);
    const markA = ownOps(w.a).length;
    const r = await tourOn(w.n, pid, DAY(1)); // la carte 2 a l'échéance du lendemain : « aujourd'hui » pour ce tour
    expect(r.lines).toEqual(['Une règle d’échéance a agi sur 1 carte.']);
    expect(commentsOf(w.a).map((c) => c.item_id)).toEqual([cards[0]!.id]); // pas encore reçu chez A
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(commentsOf(x).map((c) => c.item_id).sort()).toEqual([cards[0]!.id, cards[1]!.id].sort());
      expect(rowsOf(x, 'rule_fired')).toHaveLength(2);
      expect(failedHere(x)).toEqual([]);
    }
    expect(ownOps(w.a).length).toBe(markA);
    for (const t of TABLES) expect(stripped(rowsOf(w.a, t)), t).toEqual(stripped(rowsOf(w.n, t)));
  }, 600_000);

  it('deux postes font leur tour avant de se recevoir : les marques convergent vers une seule ; les actions idempotentes (étiquette) ne se doublent pas', async () => {
    const w = await world(BACKEND_MODULES, () => new Date(T0));
    const { pid, cards, urgent } = await seed(w);
    await w.a.call('rule.update', { projectId: pid, id: (await w.a.call('rule.list', { projectId: pid })).rules[0]!.id, spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'label', mode: 'add', label: urgent }] } as never });
    await settle(w);
    await tourOn(w.a, pid, TODAY);
    await tourOn(w.n, pid, TODAY); // N n'a pas encore reçu le tour de A
    await settle(w);
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(rowsOf(x, 'rule_fired')).toHaveLength(1);
      expect(rowsOf(x, 'label_assignments').filter((a) => a.item_id === cards[0]!.id && a.label_id === urgent)).toHaveLength(1);
    }
    // Les marques sont identiques à l'octet (ni auteur ni heure : qui a agi se lit dans rule_runs). Les lignes d'étiquette gardent l'auteur de la pose de chacun : écriture ordinaire de T11/D2A, hors lot.
    expect(stripped(rowsOf(w.n, 'rule_fired'))).toEqual(stripped(rowsOf(w.a, 'rule_fired')));
    expect(rowsOf(w.a, 'rule_runs')).toHaveLength(2); // deux exécutions : la limite dite (deux postes qui agissent avant de se recevoir)
  }, 600_000);

  it('opérations forgées reçues (carte ou règle d’un autre projet, clé hostile, jour impossible, identifiant hostile) : refusées en entière, aucune marque ajoutée, la file continue', async () => {
    const w = await world(BACKEND_MODULES, () => new Date(T0));
    const { pid, two, cards, foreign, today } = await seed(w);
    await tourOn(w.a, pid, TODAY);
    await settle(w);
    const tpl = opsOf(w.a, 'rule.claimFired').at(-1)!;
    const before = JSON.stringify(rowsOf(w.p, 'rule_fired'));
    const base = { projectId: pid, ruleId: today.id, itemId: cards[1]!.id, fireKey: `${TODAY}:today`, today: TODAY };
    forge(w.a, tpl, 'f-carte-etrangere', { ...base, itemId: foreign.id });
    forge(w.a, tpl, 'f-projet-etranger', { ...base, projectId: two.p.id });
    forge(w.a, tpl, 'f-cle-hostile', { ...base, fireKey: '../../x' });
    forge(w.a, tpl, 'f-cle-gigantesque', { ...base, fireKey: 'x'.repeat(10_000) });
    forge(w.a, tpl, 'f-cle-date-impossible', { ...base, fireKey: '2026-02-30:today' });
    forge(w.a, tpl, 'f-jour-impossible', { ...base, today: '2026-13-40' });
    forge(w.a, tpl, 'f-jour-9999', { ...base, today: '9999-12-31' });
    forge(w.a, tpl, 'f-jour-tableau', { ...base, today: ['2026-03-10'] });
    forge(w.a, tpl, 'f-regle-inconnue', { ...base, ruleId: '00000000-0000-4000-8000-0000000000aa' });
    forge(w.a, tpl, 'f-carte-hostile', { ...base, itemId: '../etc/passwd' });
    forge(w.a, tpl, 'f-champ-en-trop', { ...base, extra: 1 });
    await tourOn(w.a, pid, DAY(1)); // la file continue : un vrai tour derrière les faux
    await settle(w);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(rowsOf(x, 'rule_fired').map((r) => r.fire_key), 'rien d’autre que les deux vraies marques').toEqual([`${TODAY}:today`, `${DAY(1)}:today`]);
      expect(rowsOf(x, 'rule_fired').every((r) => r.project_id === pid)).toBe(true);
    }
    expect(JSON.parse(before)).toHaveLength(1);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('rule.claimFired');
  }, 900_000);

  it('poste ancien sans le module `rules` : refus propre à la jonction, rien d’écrit', async () => {
    const old = BACKEND_MODULES.filter((m) => m.id !== 'rules');
    await expect(world(old)).rejects.toThrow(/version plus récente du logiciel/);
  }, 300_000);
});
