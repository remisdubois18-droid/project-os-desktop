/** Heure fausse (D-618) : dite dès le premier passage, avec l'ordinateur en cause ; plus rien une fois l'heure réglée. */
import { expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, ordinateur, passage, projetPartage, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const HEURE = 3_600_000;
/** Règle l'heure d'un ordinateur, à `ecart` de la vraie. */
const regle = (o: Ordinateur, ecart: number): void => {
  o.s.clockNow = () => new Date(Date.now() + ecart).toISOString();
};

it('en avance : les autres lisent de quel ordinateur il s’agit ; remis à l’heure, il dit quand ses modifications partiront', async () => {
  const { bo, fiche } = await projetPartage();
  regle(bo, 2 * HEURE);
  await renomme(bo, fiche, 'Relu par Bo');
  await bo.echange();
  const vue = await passage(ana);
  expect(vue.waiting).toBe(1);
  expect(vue.problem).toMatchObject({
    kind: 'clock',
    message: 'L’heure de l’ordinateur « Poste Bo » (Bo) est en avance sur celle de cet ordinateur. Vérifiez les deux, puis réglez dans Windows celle qui est fausse. Ses envois attendent.',
  });

  regle(bo, 0);
  await renomme(bo, fiche, 'Relu deux fois');
  const chezBo = await passage(bo);
  expect(chezBo.toSend).toBe(1);
  expect(chezBo.problem).toMatchObject({ kind: 'clock' });
  expect(chezBo.problem?.message).toMatch(/^L’heure de cet ordinateur a reculé\. Si elle est juste maintenant, vos dernières modifications partiront toutes seules le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}\. Sinon, réglez-la dans Windows\.$/);

  // L'heure réelle a rattrapé l'erreur : tout passe, et l'écran n'en parle plus.
  for (const o of [bo, ana]) regle(o, 2 * HEURE);
  expect((await passage(bo)).problem).toBeNull();
  expect((await passage(ana)).problem).toBeNull();
  expect((await ana.call('items.get', { id: fiche })).title).toBe('Relu deux fois');
}, 120_000);

it('en retard sur plusieurs : c’est l’heure de cet ordinateur qui est à régler', async () => {
  const { bo, projet, fiche } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await ana.call('team.setAccess', { projectId: projet, memberId: (await cy.equipe()).members.find((m) => m.me)!.id, access: { kind: 'owner' } });
  await tour(ana, cy, bo);
  regle(bo, -2 * HEURE);
  await renomme(ana, fiche, 'Relu par Ana');
  await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'Appeler le fournisseur' });
  await tour(ana, cy);
  expect((await passage(bo)).problem).toMatchObject({ kind: 'clock', message: expect.stringMatching(/^L’heure de cet ordinateur est en retard sur celle de l’ordinateur « .+ » \(.+\)\. Réglez-la dans Windows/) });

  regle(bo, 0);
  expect((await passage(bo)).problem).toBeNull();
  expect((await bo.call('items.get', { id: fiche })).title).toBe('Relu par Ana');
}, 120_000);
