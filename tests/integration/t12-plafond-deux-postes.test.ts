/**
 * T12b (UC-42) — le plafond sur deux postes et un point : le plafond voyage avec le projet (relais, fichier du projet) ; le compte de l'heure est le même chez le
 * poste qui reçoit la main (il est compté dans `rule_runs`, table répliquée) ; N respecte le plafond posé chez A sans le recompter à zéro. Postes simulés.
 */
import { describe, expect, it } from 'vitest';
import { boards, failedHere, noConflict, rowsOf, settle, stripped, VIEW, world } from './t11-montage';

describe('T12b : plafond sur deux postes', () => {
  it('le plafond et le compte de l’heure voyagent : N reprend à 5 sur 10 et la 6e action de N est refusée', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    const rule = (await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'R', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } as never })).rules[0]!;
    await w.a.call('rule.setCap', { projectId: pid, maxPerHour: 10 });
    for (let i = 0; i < 5; i++) await w.a.call('rule.begin', { projectId: pid, ruleId: rule.id, cardId: cards[0]!.id, station: 'poste-A' });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of ['rule_settings', 'rule_runs', 'automation_rules']) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    const seen = await w.n.call('rule.list', { projectId: pid });
    expect([seen.capPerHour, seen.usedInHour]).toEqual([10, 5]);
    const begin = () => w.n.call('rule.begin', { projectId: pid, ruleId: rule.id, cardId: cards[0]!.id, station: 'poste-N' });
    for (let i = 0; i < 5; i++) await begin();
    await expect(begin()).rejects.toMatchObject({ code: 'CONFLICT' });
    // La main revient chez A : il reçoit les 5 actions de N et ne repart pas de zéro.
    await settle(w);
    const back = await w.a.call('rule.list', { projectId: pid });
    expect([back.capPerHour, back.usedInHour]).toEqual([10, 10]);
    await expect(w.a.call('rule.begin', { projectId: pid, ruleId: rule.id, cardId: cards[0]!.id, station: 'poste-A' })).rejects.toMatchObject({ code: 'CONFLICT' });
  }, 300_000);

  it('un plafond hors bornes ou d’un autre projet, reçu en opération forgée : refusé en entier, rien d’écrit', async () => {
    const w = await world();
    const { one, two } = await boards(w);
    await w.a.call('rule.setCap', { projectId: one.p.id, maxPerHour: 25 });
    await settle(w);
    const { forge, opsOf, refusedHere } = await import('./t11-montage');
    const before = JSON.stringify(rowsOf(w.p, 'rule_settings'));
    const tpl = opsOf(w.a, 'rule.setCap').at(-1)!;
    forge(w.a, tpl, 'f-cap-bas', { projectId: one.p.id, maxPerHour: 1 });
    forge(w.a, tpl, 'f-cap-haut', { projectId: one.p.id, maxPerHour: 100000 });
    forge(w.a, tpl, 'f-cap-chemin', { projectId: '../x', maxPerHour: 30 });
    forge(w.a, tpl, 'f-cap-inconnu', { projectId: '00000000-0000-4000-8000-000000000009', maxPerHour: 30 });
    void two;
    await w.a.call('rule.setCap', { projectId: one.p.id, maxPerHour: 26 }); // la file continue
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(rowsOf(x, 'rule_settings').map((r) => r.max_runs_per_hour)).toEqual([26]);
    expect(JSON.parse(before)).toHaveLength(1);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method).toBe('rule.setCap');
  }, 600_000);
});
