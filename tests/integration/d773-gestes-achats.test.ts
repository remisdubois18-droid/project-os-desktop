/** D-773 à D-778 — les gestes des achats sur la méthode fournie « par phases », par les vrais appels : accord, réception, remise, paiement, clôture. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { Item } from '../../src/core/contracts/entities';
import { addOrderLines, handOver, payInvoice, receiveDelivery, registerEquipment, type GestureCall } from '../../src/core/procurement';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Achats' });
  const p = await app.call('projects.create', { name: 'Renouveler les écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  const def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' })).definition;
  const config = def.modules!.procurement as ProcurementConfig;
  const call = ((m: string, q: unknown) => app.call(m as never, q as never)) as unknown as GestureCall;
  const create = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId: p.id, typeKey, title, fields } as never) as unknown as Promise<Item>;
  const get = (id: string) => app.call('items.get', { id });
  const summary = () => app.call('procurement.summary', { projectId: p.id });
  return { app, p, def, config, call, create, get, summary, any: (m: string, q: unknown) => app.call(m as never, q as never) as Promise<unknown> };
}

describe('achats de bout en bout', () => {
  it('commande accordée, livrée en deux fois, matériel remis, facture payée', async () => {
    const m = await monde();
    const bc = await m.create('commande', 'Écrans des bureaux');
    // Sans montant, l'accord ne se demande pas ; une commande ne part pas sans accord.
    await expect(m.any('items.transition', { id: bc.id, rev: bc.rev, to: 'accord_demande' })).rejects.toThrow(/montant de la commande/);
    await expect(m.any('items.transition', { id: bc.id, rev: bc.rev, to: 'en_cours' })).rejects.toThrow();
    await m.any('items.update', { id: bc.id, rev: bc.rev, fields: { montant: 1500 } });
    await passerCommande(m.any, bc.id);
    const placed = await m.get(bc.id);
    expect(placed.state).toBe('en_cours');
    expect(placed.fields.accord_le).toBeTruthy();
    expect(placed.fields.date_piece).toBeTruthy();

    const cfg = m.config.orderLines![0]!;
    await addOrderLines(m.call, m.p.id, cfg, bc.id, [
      { article: 'Écran 24 pouces', quantity: 10, unitPrice: 100, expected: '2026-01-10' },
      { article: 'Bras articulé', quantity: 5, unitPrice: 100, expected: null },
    ]);
    let s = await m.summary();
    const lines = () => Object.fromEntries(s.orderLines.map((l) => [l.title, l]));
    expect(s.orders[0]).toMatchObject({ delivery: 'waiting', linesTotal: 1500, receivedShare: 0 });

    const order = { id: bc.id, projectId: m.p.id, typeKey: 'commande' };
    const input = (l: { delivered: number; refused?: number; title: string; reason?: string }[], checked = false) => ({
      date: '2026-01-12', note: 'BL-7', person: '', checked,
      lines: l.map((x) => ({ line: lines()[x.title]!, delivered: x.delivered, refused: x.refused ?? 0, reason: x.reason ?? '' })),
    });
    await expect(receiveDelivery(m.call, m.def, m.config, order, input([{ title: 'Écran 24 pouces', delivered: 1, refused: 2 }]))).rejects.toThrow(/refusée dépasse/);
    const first = await receiveDelivery(m.call, m.def, m.config, order, input([{ title: 'Écran 24 pouces', delivered: 8, refused: 1, reason: 'dalle cassée' }, { title: 'Bras articulé', delivered: 5 }], true));
    expect(first.completed).toBe(1);
    expect((await m.get(first.receipt.id)).state).toBe('controlee');
    s = await m.summary();
    expect(lines()['Écran 24 pouces']).toMatchObject({ accepted: 7, refused: 1, remaining: 3, status: 'partial' });
    expect(lines()['Bras articulé']).toMatchObject({ status: 'received', state: 'soldee' });
    await receiveDelivery(m.call, m.def, m.config, order, input([{ title: 'Écran 24 pouces', delivered: 3 }]));
    s = await m.summary();
    expect(s.orders[0]).toMatchObject({ delivery: 'received', receivedShare: 1 });
    expect(s.receipts).toHaveLength(2);

    const eq = m.config.equipment![0]!;
    expect(await registerEquipment(m.call, m.p.id, eq, { title: 'Écran 24 pouces', serials: ['S1', 'S2'], quantity: 1, orderLineId: lines()['Écran 24 pouces']!.id, warranty: '2029-01-12' })).toBe(2);
    s = await m.summary();
    const own = await m.get(s.equipment[0]!.id);
    await expect(m.any('items.transition', { id: own.id, rev: own.rev, to: 'remis' })).rejects.toThrow(/à qui, ou dans quel lieu/);
    await handOver(m.call, m.def, eq, own, { holder: '', place: 'Bâtiment B', date: '2026-01-15', old: 'Ancien écran' });
    s = await m.summary();
    expect(s.equipment[0]).toMatchObject({ status: 'handed', place: 'Bâtiment B', handover: '2026-01-15', old: 'Ancien écran' });

    // Repris en stock puis remis ailleurs : rien ne reste de la première remise, et le nouvel ancien est à reprendre.
    let mt = await m.get(own.id);
    mt = (await m.any('items.update', { id: mt.id, rev: mt.rev, fields: { ancien_repris_le: '2026-01-16', remis_a: 'Camille Exemple' } })) as Item;
    mt = (await m.any('items.transition', { id: mt.id, rev: mt.rev, to: 'en_stock' })) as Item;
    mt = (await m.any('items.update', { id: mt.id, rev: mt.rev, fields: { remis_a: 'Camille Exemple' } })) as Item;
    mt = await handOver(m.call, m.def, eq, mt, { holder: '', place: 'Bâtiment C', date: '2026-01-20', old: 'Autre écran' });
    expect(mt.fields).toMatchObject({ lieu: 'Bâtiment C', ancien_materiel: 'Autre écran' });
    expect(mt.fields.remis_a ?? null).toBeNull();
    expect(mt.fields.ancien_repris_le ?? null).toBeNull();

    const fa = await m.create('facture', 'Facture des écrans', { commande: bc.id, montant: 1500, date_echeance: '2026-02-15', retenue_garantie: 100 });
    expect(fa.fields.net_a_payer).toBe(1400);
    expect((await m.summary()).alerts.map((a) => a.kind)).toContain('payment_late');
    const factures = m.config.pieces!.find((c) => c.typeKey === 'facture')!;
    // Payer avant « bon à payer » est refusé.
    await expect(payInvoice(m.call, m.def, factures, fa, 1400, '2026-02-10')).rejects.toThrow(/Ouvrez la fiche/);
    const now = await m.get(fa.id);
    const ok = (await m.any('items.transition', { id: fa.id, rev: now.rev, to: 'bon_a_payer' })) as Item;
    expect(ok.fields.bon_a_payer_le).toBeTruthy();
    expect((await payInvoice(m.call, m.def, factures, ok, 1400, '2026-02-10')).state).toBe('close');
    expect((await m.summary()).alerts.map((a) => a.kind)).not.toContain('payment_late');
  }, 60_000);

  it('la clôture dit les commandes ouvertes et les factures à payer (D-778)', async () => {
    const m = await monde();
    await m.create('commande', 'Commande oubliée', { montant: 10 });
    await m.create('facture', 'Facture oubliée', { montant: 10 });
    const { checks } = await m.app.call('projects.closureOverview', { id: m.p.id });
    expect(checks.filter((c) => !c.ok).map((c) => c.message)).toEqual(expect.arrayContaining(['Aucune commande ne reste ouverte.', 'Chaque facture est « Payée », avec sa date de paiement, ou annulée.']));
  }, 60_000);

  it('un projet commencé sous la 1.15.0 change de version sans perte', async () => {
    const m = await monde();
    const p = await m.app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.phases', methodVersion: '1.15.0' });
    const bc = (await m.any('items.create', { projectId: p.id, typeKey: 'commande', title: 'Commande', fields: { montant: 500 } })) as Item;
    await m.any('items.transition', { id: bc.id, rev: bc.rev, to: 'en_cours' });
    const plan = await m.app.call('projects.migrationPlan', { id: p.id, toVersion: '1.16.0' });
    expect(plan.blocking).toEqual([]);
    const { rev } = (await m.app.call('projects.get', { id: p.id })).project;
    await m.app.call('projects.migrate', { id: p.id, rev, toVersion: '1.16.0' } as never);
    expect((await m.get(bc.id)).state).toBe('en_cours');
    const s = await m.app.call('procurement.summary', { projectId: p.id });
    expect(s.pieces[0]).toMatchObject({ stateLabel: 'Commandée', pending: false, amount: 500 });
  }, 60_000);
});
