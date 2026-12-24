/** D-564 en équipe : une action qui se répète avance, s'annule et avance de nouveau, avec la seule Modification, et tous les ordinateurs finissent pareils. */
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { runStatusRepeat, undoStatusRepeat, type StatusCall, type StatusRepeatResult } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { equipe, partout, refus } from '../helpers/equipe-droits';
import { lotOf } from '../helpers/lot-ecran';
import { echanger, fermerPostes, lire, memeEtat, modifier, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const DUE = '2026-03-10';

async function banc() {
  const e = await equipe(partout('edit'));
  const { b, projet, fiche: id } = e;
  await modifier(b, id, { fields: { echeance: DUE } });
  const series = (await b.app.call('automation.setDueRepeat', { projectId: projet, itemId: id, rule: RULE })).dueRepeats[0]!.series;
  const statut = async (p: Poste, to: string) => p.app.call('items.transition', { id, rev: lire(p, id).rev, to });
  const avancer = async (p: Poste): Promise<StatusRepeatResult> => {
    const def = (await p.app.call('projects.get', { id: projet })).method.definition as MethodDefinition;
    const direct: StatusCall = (m, x) => (p.app.call as (m: string, x: unknown) => Promise<unknown>)(m, x);
    const ctx = await readButtonContext(direct, { projectId: projet, viewKey: 'kanban', def, me: p.nom });
    const lot = await lotOf<StatusCall>(p.app);
    return lot((c) => runStatusRepeat(c, { ctx, item: lire(p, id), series, rule: RULE, today: DUE, station: p.nom }));
  };
  const annuler = async (p: Poste, r: StatusRepeatResult) => {
    const state = await p.app.call('automation.list', { projectId: projet });
    // Comme l'écran : le statut et l'action suivante dans le même lot.
    const lot = await lotOf<StatusCall>(p.app);
    return lot(async (c) => {
      await c('items.undoTransition', { id, rev: lire(p, id).rev });
      return undoStatusRepeat(c, { projectId: projet, run: r.run!, nextId: r.next!.id, nextRev: r.nextRev, state });
    });
  };
  const porteur = async (p: Poste) => (await p.app.call('automation.list', { projectId: projet })).dueRepeats[0]!.cardId;
  const partager = () => {
    echanger(e.liste);
    memeEtat(e.liste, e.scope);
    expect(e.liste.flatMap(refus)).toEqual([]);
  };
  return { ...e, id, series, statut, avancer, annuler, porteur, partager };
}

describe('une action qui se répète, en équipe', () => {
  it('trois tours chez l’un, puis la suite chez un autre : personne ne refuse, tous pareils', async () => {
    const { b, c, id, liste, statut, avancer, annuler, porteur, partager } = await banc();
    for (let tour = 1; tour <= 3; tour += 1) {
      await statut(b, 'terminee');
      const r = await avancer(b);
      expect(r, `tour ${tour}`).toMatchObject({ status: 'done', failures: [] });
      partager();
      for (const p of liste) expect(await porteur(p), p.nom).toBe(r.next!.id);
      expect(await annuler(b, r)).toMatchObject({ ok: true });
      partager();
      for (const p of liste) expect(await porteur(p), p.nom).toBe(id);
    }
    // Un autre ordinateur a reçu les annulations : il avance à son tour.
    await statut(c, 'terminee');
    const r = await avancer(c);
    expect(r).toMatchObject({ status: 'done' });
    partager();
    for (const p of liste) expect(await porteur(p), p.nom).toBe(r.next!.id);
  }, 120_000);

  it('deux ordinateurs avancent de nouveau sans s’être vus : la même avance pour tous', async () => {
    const { b, c, liste, projet, statut, avancer, annuler, porteur, partager } = await banc();
    await statut(b, 'terminee');
    await annuler(b, await avancer(b));
    await statut(b, 'terminee');
    partager();
    const [chezB, chezC] = [await avancer(b), await avancer(c)];
    expect(chezB.run!.id).toBe(chezC.run!.id);
    partager();
    const porteurs = new Set(await Promise.all(liste.map(porteur)));
    expect(porteurs.size).toBe(1);
    expect([chezB.next!.id, chezC.next!.id]).toContain([...porteurs][0]);
    for (const p of liste) expect((await p.app.call('automation.list', { projectId: projet })).dueOccurrences.filter((o) => !o.undone), p.nom).toHaveLength(1);
  }, 120_000);

  it('l’action suivante restaurée par une autre personne reprend sa place', async () => {
    const { a, b, liste, statut, avancer, annuler, porteur, partager } = await banc();
    await statut(b, 'terminee');
    const r = await avancer(b);
    await annuler(b, r);
    partager();
    await a.app.call('items.restore', { id: r.next!.id, rev: lire(a, r.next!.id).rev });
    await statut(a, 'terminee');
    partager();
    expect(await avancer(a)).toMatchObject({ status: 'done', reused: true, next: { id: r.next!.id } });
    partager();
    for (const p of liste) expect(await porteur(p), p.nom).toBe(r.next!.id);
  }, 120_000);
});
