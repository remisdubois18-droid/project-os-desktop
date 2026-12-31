/** D-818 avec l'équipe assemblée : un paiement partiel et un solde écrits sans s'être vus se voient des deux côtés. */
import { expect, it } from 'vitest';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import type { FieldValues } from '../../src/core/contracts/entities';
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

/** Factures payées puis augmentées, connues des deux ordinateurs ; les gestes de chacun, et ce que chacun lit après l'échange. */
async function augmentees(titres: readonly string[], montant = 10_000, augmente = 12_000) {
  const { bo, projet } = await projetPartage('builtin.phases');
  const appel = (o: Ordinateur) => ((m: string, p: unknown) => o.call(m as never, p as never)) as unknown as GestureCall;
  const def = (await ana.call('projects.get', { id: projet })).method.definition;
  const cfg = (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.typeKey === 'facture')!;
  const get = (o: Ordinateur, id: string) => o.call('items.get', { id });
  const ids: string[] = [];
  for (const titre of titres) {
    const f = await ana.call('items.create', { projectId: projet, typeKey: 'facture', title: titre, fields: { montant } });
    const pret = await ana.call('items.transition', { id: f.id, rev: f.rev, to: 'bon_a_payer' });
    const payee = await payInvoice(appel(ana), def, cfg, pret, montant, '2026-02-01');
    if (augmente !== montant) await ana.call('items.update', { id: f.id, rev: payee.rev, fields: { montant: augmente } });
    ids.push(f.id);
  }
  await tour(ana, bo);
  return {
    bo,
    ids,
    ecrire: async (o: Ordinateur, id: string, fields: FieldValues) => o.call('items.update', { id, rev: (await get(o, id)).rev, fields }),
    annuler: async (o: Ordinateur, id: string) => o.call('items.transition', { id, rev: (await get(o, id)).rev, to: 'bon_a_payer', comment: 'Rejet' }),
    reste: async (o: Ordinateur, id: string, date = '2026-02-10') => payInvoice(appel(o), def, cfg, await get(o, id), augmente - montant, date),
    partie: async (o: Ordinateur, id: string, amount = 500) => payPart(appel(o), cfg, await get(o, id), augmente - montant, { date: '2026-02-11', amount }),
    echange: async () => {
      for (const [a, b] of [[ana, bo], [bo, ana], [ana, bo]] as const) await tour(a, b);
    },
    lire: async (o: Ordinateur, id: string) => {
      const s = await o.call('procurement.summary', { projectId: projet });
      const f = s.invoices.find((x) => x.id === id)!;
      const { installments, lastPaid } = s.pieces.find((x) => x.id === id)!;
      return { payee: f.paid, reste: f.left, somme: installments.reduce((n, x) => n + x.amount, 0) + (lastPaid ?? 0), parts: installments.map((x) => x.amount) };
    },
  };
}

it('facture augmentée : le reste payé chez l’un, une partie chez l’autre, le premier paiement reste dans les deux ordres', async () => {
  const { bo, ids, reste, partie, echange, lire } = await augmentees(['Écrans', 'Pose']);
  const [un, deux] = ids as [string, string];
  await reste(ana, un);
  await partie(bo, un);
  await partie(bo, deux);
  await reste(ana, deux);
  await echange();
  for (const o of [ana, bo]) {
    // Les 500 comptent quand leur écriture arrive en dernier ; sinon ils attendent dans « À vérifier ».
    expect(await lire(o, un)).toMatchObject({ payee: true, somme: 12_500 });
    expect(await lire(o, deux)).toMatchObject({ payee: true, somme: 12_000 });
    for (const id of ids) expect((await lire(o, id)).parts).toContain(10_000);
    const vus = (await o.call('team.review', {})).entries.filter((e) => e.itemId === deux);
    expect(JSON.stringify(vus)).toContain('500,00');
  }
}, 90_000);

it('facture augmentée : le premier paiement annulé ou redaté chez l’un, une partie notée chez l’autre, rien n’est compté deux fois', async () => {
  const { bo, ids, partie, annuler, ecrire, echange, lire } = await augmentees(['A', 'B', 'C', 'D']);
  const [a, b, c, d] = ids as [string, string, string, string];
  await partie(bo, a);
  await annuler(ana, a);
  await annuler(ana, b);
  await partie(bo, b);
  await partie(bo, c);
  await ecrire(ana, c, { date_paiement: '2026-02-03' });
  await ecrire(ana, d, { date_paiement: '2026-02-03' });
  await partie(bo, d);
  await echange();
  for (const o of [ana, bo]) {
    for (const id of [a, b]) expect(await lire(o, id)).toMatchObject({ payee: false, reste: 11_500, somme: 500 });
    for (const id of [c, d]) expect(await lire(o, id)).toMatchObject({ payee: false, reste: 1500, somme: 10_500 });
  }
}, 90_000);

it('le reste payé le même jour et pour la même somme que le premier paiement compte aussi', async () => {
  const { bo, ids, reste, partie, echange, lire } = await augmentees(['A'], 1000, 2000);
  await reste(ana, ids[0]!, '2026-02-01');
  await partie(bo, ids[0]!, 100);
  await echange();
  for (const o of [ana, bo]) expect(await lire(o, ids[0]!)).toMatchObject({ payee: true, somme: 2100 });
}, 90_000);

it('« À vérifier » : la date et la somme du collègue se choisissent chacune, dans les deux ordres', async () => {
  const { bo, ids, reste, partie, echange, lire } = await augmentees(['A', 'B'], 1000, 2000);
  for (const id of ids) {
    await reste(ana, id, '2026-02-04');
    await partie(bo, id, 100);
    await bo.call('items.get', { id }).then(async (f) => bo.call('items.update', { id, rev: f.rev, fields: { date_paiement: '2026-02-05', outil_solde: '2026-02-05 : 900 (solde 2)' } }));
  }
  await echange();
  const choisir = async (id: string, champ: string) => {
    const e = (await ana.call('team.review', {})).entries.find((x) => x.itemId === id && x.field === champ)!;
    await ana.call('team.settleReview', { id: e.id, mark: e.mark, choice: { kind: 'other', key: e.others[0]!.key } });
  };
  const champs = (await ana.call('team.review', {})).entries.filter((e) => e.itemId === ids[0]).map((e) => e.field);
  expect(champs).toEqual(expect.arrayContaining(['Date de paiement', 'Dernier paiement']));
  await choisir(ids[0]!, 'Date de paiement');
  await choisir(ids[0]!, 'Dernier paiement');
  await choisir(ids[1]!, 'Dernier paiement');
  await choisir(ids[1]!, 'Date de paiement');
  for (const id of ids) {
    expect((await ana.call('items.get', { id })).fields).toMatchObject({ date_paiement: '2026-02-04', outil_solde: '2026-02-04 : 1000 (solde 2)' });
    expect(await lire(ana, id)).toMatchObject({ payee: true, somme: 2100 });
  }
}, 90_000);

it('même facture ajoutée par deux personnes : signalée chez les deux dès l’échange, puis écartée pour les deux', async () => {
  const { bo, projet } = await projetPartage('builtin.phases');
  const ajouter = (o: Ordinateur, numero_facture: string) => o.call('items.create', { projectId: projet, typeKey: 'facture', title: 'Écrans', fields: { montant: 1000, numero_facture } });
  const [un, deux] = [await ajouter(ana, 'F-118'), await ajouter(bo, 'n° f 118')];
  const echange = async () => {
    for (const [a, b] of [[ana, bo], [bo, ana], [ana, bo]] as const) await tour(a, b);
  };
  const doubles = async (o: Ordinateur) => {
    const s = await o.call('procurement.summary', { projectId: projet });
    return { memes: Object.fromEntries(s.invoices.map((f) => [f.id, f.sameNumber ?? []])), alertes: s.alerts.filter((a) => a.kind === 'same_number').length };
  };
  await echange();
  for (const o of [ana, bo]) expect((await doubles(o)).memes).toEqual({ [un.id]: [deux.id], [deux.id]: [un.id] });
  const vue = await bo.call('items.get', { id: un.id });
  await bo.call('items.update', { id: un.id, rev: vue.rev, fields: { outil_numero_accepte: 'F-118' } });
  await echange();
  for (const o of [ana, bo]) expect(await doubles(o)).toEqual({ memes: { [un.id]: [], [deux.id]: [] }, alertes: 0 });
}, 90_000);
