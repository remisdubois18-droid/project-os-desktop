/**
 * Trois ordinateurs d'une équipe sur un vrai partage réseau (D-542) : Ana et Bo par deux connexions distinctes, Cléo à travers le relais qui coupe.
 * Les mêmes programmes et les mêmes contrôles que `tests/equipe/`.
 */
import { afterAll, afterEach, expect, it } from 'vitest';
import { journee } from '../equipe/journee';
import { jusqua, memeEtat, retirerEquipes, retirerProgrammes, tour, troisPostes, type Dehors } from '../equipe/postes';
import { dossierEssai, noter, relais, retablir } from './montage';

afterEach(async () => {
  await relais('ouvert');
  await retirerEquipes();
});
afterAll(retirerProgrammes);

/** Le dossier d'équipe, sous l'adresse de chacun. */
function partage(nom: string): Dehors {
  const d = dossierEssai(nom);
  return { reel: d.serveur, vu: { Ana: d.a, Bo: d.b, Cléo: d.relaye } };
}

it('une équipe se forme, travaille et se retrouve', async () => {
  const debut = Date.now();
  const t = await troisPostes('dossier partagé', {}, partage('equipe'));
  const { ana, bo, cleo, projet } = t;
  for (const p of [ana, bo, cleo]) await p.cree(projet, `Fiche de ${p.nom}`);
  await jusqua(async () => (await Promise.all([ana, bo, cleo].map((p) => p.titres(projet)))).every((x) => x.length === 4), ana, bo, cleo);
  await tour(ana, bo, cleo);
  await memeEtat(ana, bo, cleo);
  expect(await cleo.titres(projet)).toHaveLength(4);
  noter('Équipe de trois ordinateurs sur le partage : entrée, partage d’un projet, échange', 'le même état partout', `le même état, en ${Math.round((Date.now() - debut) / 1000)} s`, true);
});

it.each([['franche', 'ferme'], ['muette', 'muet']] as const)('une journée, avec arrêts nets et coupure %s', async (nom, commande) => {
  const debut = Date.now();
  const t = await troisPostes('dossier partagé', {}, partage(`journee-${nom}`), true);
  const { equipe, cleo } = t;
  await journee(equipe, t.projet, {
    manches: 6,
    graine: 3,
    calmeMs: 240_000,
    async couper() {
      expect(await relais(commande)).toBe(commande);
      return { touches: [cleo], retablir: async () => void (await retablir()) };
    },
  });
  noter(`Équipe : gestes au hasard, un ordinateur arrêté net à chaque manche, coupure ${nom} d’un autre`, 'le même état partout, rien de perdu', `conforme, en ${Math.round((Date.now() - debut) / 1000)} s`, true);
});
