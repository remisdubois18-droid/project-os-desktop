/** D-818 avec l'équipe assemblée : un paiement partiel et un solde écrits sans s'être vus se voient des deux côtés. */
import { expect, it } from 'vitest';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import { payInvoice, payPart, type GestureCall } from '../../src/core/procurement';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

it('300 chez l’un, les 1 000 chez l’autre : 1 300 payés pour 1 000, signalé', async () => {
  const { bo, projet } = await projetPartage('builtin.phases');
  const appel = (o: Ordinateur) => ((m: string, p: unknown) => o.call(m as never, p as never)) as unknown as GestureCall;
  const get = (o: Ordinateur) => o.call('items.get', { id });
  const f = await ana.call('items.create', { projectId: projet, typeKey: 'facture', title: 'Écrans', fields: { montant: 1000 } });
  const { id } = f;
  await ana.call('items.transition', { id, rev: f.rev, to: 'bon_a_payer' });
  await tour(ana, bo);
  const def = (await ana.call('projects.get', { id: projet })).method.definition;
  const cfg = (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
  await payPart(appel(bo), cfg, await get(bo), 1000, { date: '2026-02-01', amount: 300 });
  await payInvoice(appel(ana), def, cfg, await get(ana), 1000, '2026-02-02');
  await tour(ana, bo);
  await tour(bo, ana);
  await tour(ana, bo);
  for (const o of [ana, bo]) {
    const s = await o.call('procurement.summary', { projectId: projet });
    expect(s.alerts.find((a) => a.kind === 'paid_over_due')?.message).toMatch(/1.300.* déjà payés pour 1.000/);
  }
}, 90_000);

it('facture augmentée : le reste payé chez l’un, une partie chez l’autre, le premier paiement reste dans les deux ordres', async () => {
  const { bo, projet } = await projetPartage('builtin.phases');
  const appel = (o: Ordinateur) => ((m: string, p: unknown) => o.call(m as never, p as never)) as unknown as GestureCall;
  const def = (await ana.call('projects.get', { id: projet })).method.definition;
  const cfg = (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
  const ids: string[] = [];
  for (const titre of ['Écrans', 'Pose']) {
    const f = await ana.call('items.create', { projectId: projet, typeKey: 'facture', title: titre, fields: { montant: 10_000 } });
    const pret = await ana.call('items.transition', { id: f.id, rev: f.rev, to: 'bon_a_payer' });
    const payee = await payInvoice(appel(ana), def, cfg, pret, 10_000, '2026-02-01');
    await ana.call('items.update', { id: f.id, rev: payee.rev, fields: { montant: 12_000 } });
    ids.push(f.id);
  }
  await tour(ana, bo);
  const reste = async (o: Ordinateur, id: string) => payInvoice(appel(o), def, cfg, await o.call('items.get', { id }), 2000, '2026-02-10');
  const partie = async (o: Ordinateur, id: string) => payPart(appel(o), cfg, await o.call('items.get', { id }), 2000, { date: '2026-02-11', amount: 500 });
  await reste(ana, ids[0]!);
  await partie(bo, ids[0]!);
  await partie(bo, ids[1]!);
  await reste(ana, ids[1]!);
  for (const [a, b] of [[ana, bo], [bo, ana], [ana, bo]] as const) await tour(a, b);
  for (const o of [ana, bo]) {
    const s = await o.call('procurement.summary', { projectId: projet });
    for (const f of s.invoices) {
      const payes = s.pieces.find((p) => p.id === f.id)!;
      const somme = payes.installments.reduce((n, x) => n + x.amount, 0) + (payes.lastPaid ?? 0);
      expect(payes.installments.map((x) => x.amount)).toContain(10_000);
      expect(f.paid).toBe(true);
      // Les 500 comptent quand leur écriture arrive en dernier ; sinon ils attendent dans « À vérifier ».
      expect(somme).toBe(f.id === ids[0] ? 12_500 : 12_000);
      if (f.id === ids[1]) {
        const vus = (await o.call('team.review', {})).entries.filter((e) => e.itemId === f.id);
        expect(JSON.stringify(vus)).toContain('500,00');
      }
    }
  }
}, 90_000);
