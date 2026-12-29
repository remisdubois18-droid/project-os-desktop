/** D-817 avec l'équipe assemblée : l'accord redonné par l'un vaut chez l'autre, même quand la fiche ne change pas. */
import { expect, it } from 'vitest';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { passerCommande } from '../helpers/achats';

equipeAssemblee();

it('montant changé chez l’un, accord redonné chez l’autre, lu pareil des deux côtés', async () => {
  const { bo, projet } = await projetPartage('builtin.phases');
  const vu = async (o: Ordinateur) => (await o.call('procurement.summary', { projectId: projet })).orders[0]!.agreementChange;
  const { id } = await ana.call('items.create', { projectId: projet, typeKey: 'commande', title: 'Écrans', fields: { montant: 100 } });
  await passerCommande((m, p) => ana.call(m as never, p as never), id);
  await tour(ana, bo);
  await bo.call('items.update', { id, rev: (await bo.call('items.get', { id })).rev, fields: { montant: 150 } });
  await tour(bo, ana);
  expect(await vu(ana)).toMatchObject({ agreed: 100, now: 150, changedBy: 'Bo' });
  expect(await vu(bo)).toMatchObject({ agreed: 100, now: 150 });
  await ana.call('procurement.confirmAmount', { itemId: id, rev: (await ana.call('items.get', { id })).rev, amount: 150 });
  await tour(ana, bo);
  expect(await vu(ana)).toBeNull();
  expect(await vu(bo)).toBeNull();
}, 90_000);

it('montant changé chez l’un sans être échangé, accord donné chez l’autre sur l’ancien : signalé des deux côtés', async () => {
  const { bo, projet } = await projetPartage('builtin.phases');
  const vu = async (o: Ordinateur) => (await o.call('procurement.summary', { projectId: projet })).orders[0]!.agreementChange;
  const go = async (o: Ordinateur, to: string) => o.call('items.transition', { id, rev: (await o.call('items.get', { id })).rev, to });
  const { id } = await ana.call('items.create', { projectId: projet, typeKey: 'commande', title: 'Écrans', fields: { montant: 100 } });
  await go(ana, 'accord_demande');
  await tour(ana, bo);
  await bo.call('items.update', { id, rev: (await bo.call('items.get', { id })).rev, fields: { montant: 9000 } });
  await go(ana, 'accordee');
  await tour(ana, bo);
  await tour(bo, ana);
  await tour(ana, bo);
  for (const o of [ana, bo]) {
    expect((await o.call('items.get', { id })).fields.montant).toBe(9000);
    expect(await vu(o)).toMatchObject({ agreed: 100, now: 9000, changedBy: 'Bo', changers: ['Bo'] });
  }
}, 90_000);
