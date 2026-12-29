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
