/**
 * Arrêt brutal à chaque étape (D-542) : pendant un échange, une entrée, un retrait, et côté serveur. Le processus est vraiment arrêté (SIGKILL), puis
 * relancé sur le même disque. Rien ne doit manquer ni venir en double, et l'ordinateur garde son identité.
 *
 * Par défaut, quelques étapes réparties. Toutes, à la main : `EQUIPE_ARRETS=tout npx vitest run tests/equipe/arrets.test.ts`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Arrete, LIEUX, membre, memeEtat, retirerProgrammes, tour, troisPostes, type Equipe, type Poste } from './postes';

const TOUT = process.env.EQUIPE_ARRETS === 'tout';
/** Étapes essayées par défaut dans chaque cas. */
const QUELQUES = 6;
/** Essais menés en même temps ; chacun a jusqu'à trois ordinateurs. */
const ENSEMBLE = 3;
const DELAI = TOUT ? 1_800_000 : 240_000;

afterAll(retirerProgrammes);

/** Mène `essai` pour des étapes réparties de 1 à `total`, ou pour toutes ; rend le nombre d'arrêts vraiment provoqués. */
async function chaque(total: number, essai: (etape: number) => Promise<boolean>): Promise<number> {
  const etapes = TOUT ? Array.from({ length: total }, (_, i) => i + 1) : [...new Set(Array.from({ length: QUELQUES }, (_, i) => 1 + Math.round((i * (total - 1)) / (QUELQUES - 1))))];
  let arrets = 0;
  let echec: Error | null = null;
  await Promise.all(Array.from({ length: ENSEMBLE }, async () => {
    for (let etape = etapes.shift(); etape !== undefined && !echec; etape = etapes.shift()) {
      try {
        if (await essai(etape)) arrets += 1;
      } catch (e) {
        echec ??= new Error(`Étape ${etape} sur ${total} : ${(e as Error).message}`, { cause: e });
      }
    }
  }));
  if (echec) throw echec as Error;
  return arrets;
}
/** Vrai : le processus s'est arrêté pendant ce travail. */
const arrete = (travail: Promise<unknown>): Promise<boolean> => travail.then(() => false, (e: unknown) => (e instanceof Arrete ? true : Promise.reject(e as Error)));

/** Un essai sur une copie de `modele`, retirée ensuite. */
async function surCopie<T>(modele: Equipe, essai: (equipe: Equipe, postes: [Poste, Poste, Poste]) => Promise<T>): Promise<T> {
  const equipe = modele.copie();
  try {
    await equipe.demarreServeur();
    return await essai(equipe, equipe.postes as [Poste, Poste, Poste]);
  } finally {
    await equipe.retire();
  }
}
const SUR = (fait: number, total: number): void => {
  if (TOUT) process.stderr.write(`[arrêts] ${expect.getState().currentTestName} : ${fait} arrêts pour ${total} étapes\n`);
  // Le nombre d'étapes varie un peu d'un passage à l'autre : la toute dernière peut ne pas être atteinte.
  expect(fait).toBeGreaterThan(0);
};

describe.each(LIEUX)('par un %s', (lieu) => {
  let modele: Equipe;
  let projet: string;
  /** Ana a envoyé une fiche ; Bo ne l'a pas lue, et a trois gestes à envoyer, dont un long texte. */
  beforeAll(async () => {
    const t = await troisPostes(lieu);
    ({ equipe: modele, projet } = t);
    const { id, rev } = await t.bo.cree(projet, 'De Bo, une');
    await t.bo.call('items.update', { id, rev, fields: { description: 'Le métier attend. '.repeat(100) } });
    await t.bo.cree(projet, 'De Bo, deux');
    // Arrêté avant l'envoi d'Ana : le petit serveur l'aurait prévenu aussitôt.
    await t.bo.tue();
    await t.ana.cree(projet, 'D’Ana');
    await tour(t.ana);
    for (const p of [t.ana, t.cleo]) await p.ferme();
    await modele.arrete();
  }, 90_000);
  afterAll(() => modele?.retire());
  const ATTENDUS = ['De Bo, deux', 'De Bo, une', 'D’Ana', 'Écrire le cahier des charges'];

  it('pendant un échange qui reçoit et qui envoie', async () => {
    const total = await surCopie(modele, async (_e, [, bo]) => {
      await bo.demarre({ etapes: true });
      await bo.armer(null);
      await bo.echange();
      return bo.etapes();
    });
    expect(total).toBeGreaterThan(20);
    SUR(await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
      await bo.demarre({ etapes: true });
      const { ordinateur } = await bo.etat();
      await bo.armer(etape);
      const coupe = await arrete(bo.passage());
      await bo.tue();
      // La personne rouvre, continue, et les autres arrivent.
      await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
      await bo.cree(projet, 'Après l’arrêt');
      await tour(bo, ana, cleo, bo);
      const vu = await memeEtat(ana, bo, cleo);
      expect(await cleo.titres(projet)).toEqual(['Après l’arrêt', ...ATTENDUS]);
      expect((await bo.etat()).ordinateur).toBe(ordinateur);
      expect(Object.keys(vu.partage)).toHaveLength(2);
      return coupe;
    })), total);
  }, DELAI);

  it('pendant un enregistrement', async () => {
    const total = await surCopie(modele, async (_e, [, bo]) => {
      await bo.demarre({ etapes: true });
      await bo.armer(null);
      await bo.cree(projet, 'Au moment de la panne');
      return bo.etapes();
    });
    expect(total).toBeGreaterThan(0);
    SUR(await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
      await bo.demarre({ etapes: true });
      await bo.armer(etape);
      const coupe = await arrete(bo.cree(projet, 'Au moment de la panne'));
      await bo.tue();
      await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
      await tour(bo, ana, cleo, bo);
      await memeEtat(ana, bo, cleo);
      const titres = await ana.titres(projet);
      // Enregistrée en entier, ou pas du tout ; jamais deux fois.
      expect([ATTENDUS, ['Au moment de la panne', ...ATTENDUS]]).toContainEqual(titres);
      if (!coupe) expect(titres).toContain('Au moment de la panne');
      return coupe;
    })), total);
  }, DELAI);

  it('pendant le retrait d’une personne : le retrait aboutit, et elle ne lit plus la suite', async () => {
    const retrait = async (ana: Poste, bo: string): Promise<void> => {
      await ana.call('team.removeMember', { memberId: bo });
      await ana.echange();
    };
    const idDe = async (ana: Poste): Promise<string | undefined> => (await ana.equipeVue()).members.find((m) => m.name === 'Bo')?.id;
    const total = await surCopie(modele, async (_e, [ana]) => {
      await ana.demarre({ etapes: true });
      const id = (await idDe(ana))!;
      await ana.armer(null);
      await retrait(ana, id);
      return ana.etapes();
    });
    SUR(await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
      await ana.demarre({ etapes: true });
      const id = (await idDe(ana))!;
      await ana.armer(etape);
      const coupe = await arrete(retrait(ana, id));
      await ana.tue();
      await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
      // Coupé avant d'être enregistré : la personne le voit et le refait.
      if (await idDe(ana)) await ana.call('team.removeMember', { memberId: id });
      await tour(ana, cleo, ana, cleo);
      await cleo.cree(projet, 'Sans Bo');
      await tour(cleo, ana);
      await bo.passage();
      expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed' });
      expect(await bo.titres(projet)).not.toContain('Sans Bo');
      expect(await ana.titres(projet)).toEqual(['D’Ana', 'Sans Bo', 'Écrire le cahier des charges']);
      expect(await cleo.titres(projet)).toEqual(await ana.titres(projet));
      return coupe;
    })), total);
  }, DELAI);

  it('pendant l’entrée d’une personne : elle finit par entrer, une seule fois', async () => {
    /** Les gestes de l'invitée, chacun repris s'il a été coupé. */
    const entree = async (equipe: Equipe, ana: Poste, dao: Poste, code: string): Promise<void> => {
      if ((await dao.call('team.overview')).kind === 'none') await equipe.demande(dao, code);
      await dao.echange();
      await ana.echange();
      await dao.echange();
      const [demande] = (await ana.equipeVue()).requests;
      if (demande) await ana.call('team.answerRequest', { requestId: demande.id, accept: true });
      await tour(ana, dao, dao);
    };
    const total = await surCopie(modele, async (equipe, [ana]) => {
      const dao = await equipe.poste('Dao').demarre({ etapes: true });
      await ana.demarre();
      const code = await equipe.invite(ana, dao);
      await dao.armer(null);
      await entree(equipe, ana, dao, code);
      return dao.etapes();
    });
    SUR(await chaque(total, (etape) => surCopie(modele, async (equipe, [ana, , cleo]) => {
      const dao = await equipe.poste('Dao').demarre({ etapes: true });
      await ana.demarre();
      const code = await equipe.invite(ana, dao);
      await dao.armer(etape);
      const coupe = await arrete(entree(equipe, ana, dao, code));
      await dao.tue();
      await Promise.all([dao.demarre(), cleo.demarre()]);
      if ((await dao.call('team.overview')).kind !== 'active') await entree(equipe, ana, dao, code);
      await tour(ana, dao, cleo, dao, ana);
      const memberId = await membre(dao);
      for (const p of [ana, cleo, dao]) expect((await p.equipeVue()).members.filter((m) => m.name === 'Dao').map((m) => [m.id, m.devices.length]), p.nom).toEqual([[memberId, 1]]);
      return coupe;
    })), total);
  }, DELAI);
});

describe('le petit serveur lui-même', () => {
  it('arrêté pendant qu’il range un envoi : il repart avec tout ce qu’il a dit avoir reçu', async () => {
    const t = await troisPostes('petit serveur');
    const { equipe: modele, projet } = t;
    try {
      await t.bo.cree(projet, 'De Bo');
      await t.ana.cree(projet, 'D’Ana');
      // Arrêtés net : une fermeture enverrait ce qui reste.
      await modele.arrete();
      const total = await surCopie(modele, async (equipe, [, bo]) => {
        await bo.demarre();
        await equipe.armeServeur(null);
        await bo.echange();
        return equipe.etapesServeur();
      });
      SUR(await chaque(total, (etape) => surCopie(modele, async (equipe, [ana, bo, cleo]) => {
        await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
        await equipe.armeServeur(etape);
        const { problem } = await bo.passage();
        const coupe = problem !== null;
        if (coupe) expect(problem).toMatchObject({ kind: 'unreachable' });
        await equipe.tueServeur();
        await equipe.demarreServeur();
        await tour(ana, bo, cleo, ana, bo);
        await memeEtat(ana, bo, cleo);
        expect(await cleo.titres(projet)).toEqual(['De Bo', 'D’Ana', 'Écrire le cahier des charges']);
        return coupe;
      })), total);
    } finally {
      await modele.retire();
    }
  }, DELAI);
});
