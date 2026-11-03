/**
 * T11b (UC-42) — l'échéance qui se répète sur deux postes et un point réels, en processus (postes simulés : jamais deux PC). Preuves : A coche et
 * avance ; N reçoit les écritures ORDINAIRES (carte propre, archive, ligne d'exécution, occurrence, série) et **ne recalcule ni n'exécute rien** ;
 * N qui coche la même échéance APRÈS réception est refusé (une seule avance, aucune seconde carte) ; deux postes qui réclament la même échéance
 * avant de se recevoir convergent sur UNE ligne d'exécution, UNE occurrence et UNE série (les deux ont pu créer leur carte : limite dite).
 * Dates fixes. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { runDueRepeat, type DueRights } from '../../src/renderer/features/projects/views/automation-due';
import { callOf, context } from './t11-exec-montage';
import { boards, failedHere, noConflict, refusedHere, rowsOf, settle, stripped, VIEW, world } from './t11-montage';

const T = ['automation_buttons', 'automation_settings', 'automation_runs', 'automation_due_repeats', 'automation_due_occurrences'] as const;
const RIGHTS: DueRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, archive: true, press: true };
const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const GESTURES = ['board.setDone', 'board.placeCard', 'board.moveCards', 'label.attach', 'label.detach', 'items.update', 'board.archiveCards', 'comment.add', 'items.create', 'checklist.add', 'checklist.addList', 'items.reorder'];

async function start() {
  const w = await world();
  const b = await boards(w);
  const pid = b.one.p.id;
  const card = b.cards[0]!;
  const it = await w.a.call('items.get', { id: card.id });
  await w.a.call('items.update', { id: card.id, rev: it.rev, fields: { echeance: '2026-03-10' } });
  const series = (await w.a.call('automation.setDueRepeat', { projectId: pid, itemId: card.id, rule: RULE })).dueRepeats[0]!.series;
  await settle(w);
  return { w, pid, card, series };
}
const tick = async (x: Awaited<ReturnType<typeof world>>['a'], pid: string, id: string, series: string, station: string) => {
  await x.call('board.setDone', { itemId: id, done: true });
  return runDueRepeat(callOf(x), { ctx: await context(x, pid), item: await x.call('items.get', { id }), series, rule: RULE, today: '2026-03-10', station, rights: RIGHTS });
};
const ownOps = (x: Awaited<ReturnType<typeof world>>['a']) => x.requireSession().db.all<{ method: string }>('SELECT method FROM sync_ops');
const visibleTitles = async (x: Awaited<ReturnType<typeof world>>['a'], pid: string, title: string) => {
  const archived = new Set((await x.call('board.getArchive', { projectId: pid, viewKey: VIEW })).cards.map((c) => c.itemId));
  return (await x.call('items.list', { projectId: pid })).filter((i) => i.title === title && !i.deletedAt && !archived.has(i.id)).length;
};

describe('T11b : échéance qui se répète sur deux postes et un point (UC-42)', () => {
  it('A coche : mêmes lignes partout, les écritures ordinaires arrivent chez N, et N n’exécute ni ne recalcule rien', async () => {
    const { w, pid, card, series } = await start();
    const nOpsBefore = ownOps(w.n).length;
    const r = await tick(w.a, pid, card.id, series, 'poste-A');
    expect(r).toMatchObject({ status: 'done', archived: true, nextDue: '2026-04-10' });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    expect(rowsOf(w.n, 'automation_runs').filter((x) => x.source_kind === 'due')).toHaveLength(1);
    expect(rowsOf(w.n, 'automation_due_occurrences')).toHaveLength(1);
    // Chez N : la carte propre existe (écriture ordinaire reçue), l'occurrence est archivée, la série suit la carte propre, rien n'est visible deux fois.
    expect(await visibleTitles(w.n, pid, card.title)).toBe(1);
    expect((await w.n.call('board.getArchive', { projectId: pid, viewKey: VIEW })).cards.map((c) => c.itemId)).toEqual([card.id]);
    expect((await w.n.call('items.get', { id: r.next!.id })).fields.echeance).toBe('2026-04-10');
    expect((await w.n.call('automation.list', { projectId: pid })).dueRepeats[0]!.cardId).toBe(r.next!.id);
    // N n'a rien fait : aucune opération propre à N, et en particulier aucun geste ni méthode d'automatisation.
    const own = ownOps(w.n).slice(nOpsBefore);
    expect(own.filter((o) => GESTURES.includes(o.method) || o.method.startsWith('automation.'))).toEqual([]);
  }, 300_000);

  it('N coche la même échéance APRÈS réception : refusé, aucune seconde carte', async () => {
    const { w, pid, card, series } = await start();
    await tick(w.a, pid, card.id, series, 'poste-A');
    await settle(w);
    const before = (await w.n.call('items.list', { projectId: pid })).length;
    // N voit la carte ancienne archivée : l'écran n'appelle rien ; même forcé, le service refuse (la série porte une autre carte).
    const late = await runDueRepeat(callOf(w.n), { ctx: await context(w.n, pid), item: await w.n.call('items.get', { id: card.id }), series, rule: RULE, today: '2026-03-10', station: 'poste-N', rights: RIGHTS });
    expect(late.started).toBe(false);
    expect((await w.n.call('items.list', { projectId: pid })).length).toBe(before);
    expect(refusedHere(w.n)).toEqual([]);
    await settle(w);
    expect(rowsOf(w.a, 'automation_runs').filter((x) => x.source_kind === 'due')).toHaveLength(1);
    expect(await visibleTitles(w.a, pid, card.title)).toBe(1);
  }, 300_000);

  it('A et N réclament la même échéance avant de se recevoir : UNE ligne, UNE occurrence, UNE série partout ; ensuite plus rien ne s’avance', async () => {
    const { w, pid, card, series } = await start();
    // Chaque poste coche et avance de son côté (strictement simultanés : aucun n'a encore reçu l'autre).
    const [ra, rn] = [await tick(w.a, pid, card.id, series, 'poste-A'), await tick(w.n, pid, card.id, series, 'poste-N')];
    expect(ra.started && rn.started).toBe(true);
    await settle(w);
    // Deux cartes créées en même temps chez deux postes se numérotent à l'identique : le point tranche (conflit de référence, seul conflit attendu).
    for (const x of [w.a, w.n]) expect((await x.call('sync.conflicts', {})).filter((c) => c.kind !== 'reference')).toEqual([]);
    for (const x of [w.a, w.n, w.p]) {
      // Le bilan du perdant est fusionné de façon déterministe (le plus petit auteur l'emporte partout) : aucun refus, tables égales.
      expect(failedHere(x)).toEqual([]);
      expect(rowsOf(x, 'automation_runs').filter((r) => r.source_kind === 'due')).toHaveLength(1);
      expect(rowsOf(x, 'automation_due_occurrences')).toHaveLength(1);
      expect(rowsOf(x, 'automation_due_repeats')).toHaveLength(1);
    }
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    // La série porte l'une des deux cartes propres (la même partout). Limite dite : les deux postes ont pu créer leur carte avant de se recevoir.
    const pointer = rowsOf(w.a, 'automation_due_repeats')[0]!.target_card;
    expect([ra.next!.id, rn.next!.id]).toContain(pointer);
    // Ensuite, cocher l'échéance déjà avancée n'avance plus rien nulle part.
    const again = await runDueRepeat(callOf(w.a), { ctx: await context(w.a, pid), item: await w.a.call('items.get', { id: card.id }), series, rule: RULE, today: '2026-03-10', station: 'poste-A', rights: RIGHTS });
    expect(again.started).toBe(false);
  }, 400_000);
});
