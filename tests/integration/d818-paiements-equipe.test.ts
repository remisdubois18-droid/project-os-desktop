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
