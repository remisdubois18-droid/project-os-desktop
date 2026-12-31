/**
 * Arrêt brutal à chaque étape (D-542) : pendant un échange, une entrée, un retrait, et côté serveur. Le processus est vraiment arrêté (SIGKILL), puis
 * relancé sur le même disque. Rien ne doit manquer ni venir en double, et l'ordinateur garde son identité.
 *
 * Par défaut, quelques étapes réparties. Toutes, à la main : `EQUIPE_ARRETS=tout npx vitest run tests/equipe/arrets.test.ts`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Arrete, LIEUX, membre, memeEtat, retirerProgrammes, tour, troisPostes, type Equipe, type Poste } from './postes';
import { cleNeuve } from './rangement';

const TOUT = process.env.EQUIPE_ARRETS === 'tout';
/** Étapes essayées par défaut dans chaque cas. */
const QUELQUES = 6;
/** Essais menés en même temps ; chacun a jusqu'à trois ordinateurs. */
const ENSEMBLE = 3;
const DELAI = TOUT ? 1_800_000 : 240_000;

afterAll(retirerProgrammes);

/** Mène `essai` pour des étapes réparties de 1 à `total`, ou pour toutes ; vérifie que les arrêts ont vraiment eu lieu. */
async function chaque(total: number, essai: (etape: number) => Promise<boolean>): Promise<void> {
  const etapes = TOUT ? Array.from({ length: total }, (_, i) => i + 1) : [...new Set(Array.from({ length: QUELQUES }, (_, i) => 1 + Math.round((i * (total - 1)) / (QUELQUES - 1))))];
  const essayees = etapes.length;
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
  if (TOUT) process.stderr.write(`[arrêts] ${expect.getState().currentTestName} : ${arrets} arrêts pour ${total} étapes\n`);
  // Le nombre d'étapes varie d'un passage à l'autre, surtout quand un ordinateur écoute le serveur : les dernières peuvent ne pas être atteintes.
  expect(arrets).toBeGreaterThanOrEqual(Math.floor((essayees * 2) / 3));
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

describe.each(LIEUX)('par un %s', (lieu) => {
  let modele: Equipe;
  let projet: string;
  /** Ana a envoyé une fiche et son fichier joint ; Bo ne les a pas lus, et a cinq gestes à envoyer, dont un long texte, un fichier joint et un document. */
  beforeAll(async () => {
    const t = await troisPostes(lieu);
    ({ equipe: modele, projet } = t);
    // Le petit serveur prévient d'un envoi : tant qu'il tourne, un ordinateur lent a le temps d'envoyer ces gestes.
    await modele.tueServeur();
    const { id, rev } = await t.bo.cree(projet, 'De Bo, une');
    await t.bo.call('items.update', { id, rev, fields: { description: 'Le métier attend. '.repeat(100) } });
    await t.bo.cree(projet, 'De Bo, deux');
    await t.bo.joint(id, 'Pièce de Bo');
    await t.bo.importe(projet, 'Note de Bo');
    // Arrêté avant l'envoi d'Ana : le petit serveur l'aurait prévenu aussitôt.
    await t.bo.tue();
    await modele.demarreServeur();
    const deAna = await t.ana.cree(projet, 'D’Ana');
    // Un long texte voyage à part de son lot : Bo aura aussi un contenu à prendre.
    await t.ana.call('items.update', { id: deAna.id, rev: deAna.rev, fields: { description: 'La réponse est prête. '.repeat(100) } });
    await t.ana.joint(deAna.id, 'Pièce d’Ana');
    await tour(t.ana);
    for (const p of [t.ana, t.cleo]) await p.ferme();
    await modele.arrete();
  }, 90_000);
  afterAll(() => modele?.retire());
  const ATTENDUS = ['De Bo, deux', 'De Bo, une', 'D’Ana', 'Note de Bo', 'Écrire le cahier des charges'];
  /** Chaque fichier est arrivé en entier chez chacun, une seule fois. */
  const fichiersPartout = async (attendus: string[], ...postes: Poste[]): Promise<void> => {
    for (const p of postes) expect(Object.values(await p.fichiers(projet)).sort(), p.nom).toEqual(attendus);
  };
  const FICHIERS = ['Note de Bo', 'Pièce de Bo', 'Pièce d’Ana'];

  it('pendant un échange qui reçoit et qui envoie', async () => {
    const total = await surCopie(modele, async (_e, [, bo]) => {
      await bo.demarre({ etapes: true });
      await bo.armer(null);
      await bo.echange();
      return bo.etapes();
    });
    expect(total).toBeGreaterThan(20);
    await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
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
      await fichiersPartout(FICHIERS, ana, bo, cleo);
      expect((await bo.etat()).ordinateur).toBe(ordinateur);
      expect(Object.keys(vu.partage).map((x) => x.split('.')[0]).sort()).toEqual(['project', 'team', 'time']);
      return coupe;
    }));
  }, DELAI);

  it('pendant un enregistrement', async () => {
    const total = await surCopie(modele, async (_e, [, bo]) => {
      await bo.demarre({ etapes: true });
      // Sur une machine lente, un travail de fond de l'ouverture se mêle au premier compte : le plus petit est celui de l'enregistrement seul.
      const comptes: number[] = [];
      for (let i = 0; i < 3; i++) {
        await bo.armer(null);
        await bo.cree(projet, 'Au moment de la panne');
        comptes.push(await bo.etapes());
      }
      return Math.min(...comptes);
    });
    expect(total).toBeGreaterThan(0);
    await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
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
    }));
  }, DELAI);

  it('pendant l’ajout d’un document', async () => {
    const total = await surCopie(modele, async (_e, [, bo]) => {
      await bo.demarre({ etapes: true });
      await bo.armer(null);
      await bo.importe(projet, 'Au moment de la panne');
      return bo.etapes();
    });
    expect(total).toBeGreaterThan(1);
    await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
      await bo.demarre({ etapes: true });
      await bo.armer(etape);
      const coupe = await arrete(bo.importe(projet, 'Au moment de la panne'));
      await bo.tue();
      await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
      await tour(bo, ana, cleo, bo);
      await memeEtat(ana, bo, cleo);
      // Le document et son fichier, ou ni l'un ni l'autre.
      const garde = (await ana.titres(projet)).includes('Au moment de la panne');
      if (!coupe) expect(garde).toBe(true);
      await fichiersPartout(garde ? ['Au moment de la panne', ...FICHIERS] : FICHIERS, ana, bo, cleo);
      return coupe;
    }));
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
    await chaque(total, (etape) => surCopie(modele, async (_e, [ana, bo, cleo]) => {
      await ana.demarre({ etapes: true });
      const id = (await idDe(ana))!;
      const deBo = (await ana.equipeVue()).members.find((m) => m.id === id)!.devices[0]!.id;
      await ana.armer(etape);
      const coupe = await arrete(retrait(ana, id));
      await ana.tue();
      await Promise.all([ana, cleo].map((p) => p.demarre()));
      // Coupé avant d'être enregistré : la personne le voit et le refait.
      if (await idDe(ana)) await ana.call('team.removeMember', { memberId: id });
      // Bo rouvre une fois le retrait parti : encore membre, il enverrait à bon droit ce qu'il gardait, dès son ouverture.
      await ana.echange();
      await bo.demarre();
      await tour(ana, cleo, ana, cleo);
      await cleo.cree(projet, 'Sans Bo');
      await tour(cleo, ana);
      await cleNeuve(ana, cleo, deBo);
      await bo.passage();
      expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed' });
      expect(await bo.titres(projet)).not.toContain('Sans Bo');
      expect(await ana.titres(projet)).toEqual(['D’Ana', 'Sans Bo', 'Écrire le cahier des charges']);
      expect(await cleo.titres(projet)).toEqual(await ana.titres(projet));
      return coupe;
    }));
  }, DELAI);

  it.each(['Dao', 'Ana'] as const)('pendant l’entrée de Dao, %s arrêtée : Dao finit par entrer, une seule fois', async (victime) => {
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
      await ana.demarre({ etapes: true });
      const code = await equipe.invite(ana, dao);
      const compte = victime === 'Dao' ? dao : ana;
      await compte.armer(null);
      await entree(equipe, ana, dao, code);
      return compte.etapes();
    });
    await chaque(total, (etape) => surCopie(modele, async (equipe, [ana, , cleo]) => {
      const dao = await equipe.poste('Dao').demarre({ etapes: true });
      await ana.demarre({ etapes: true });
      const code = await equipe.invite(ana, dao);
      const coupee = victime === 'Dao' ? dao : ana;
      await coupee.armer(etape);
      const coupe = await arrete(entree(equipe, ana, dao, code));
      await coupee.tue();
      await Promise.all([coupee.demarre(), cleo.demarre()]);
      if ((await dao.call('team.overview')).kind !== 'active') await entree(equipe, ana, dao, code);
      await tour(ana, dao, cleo, dao, ana);
      const memberId = await membre(dao);
      for (const p of [ana, cleo, dao]) expect((await p.equipeVue()).members.filter((m) => m.name === 'Dao').map((m) => [m.id, m.devices.length]), p.nom).toEqual([[memberId, 1]]);
      return coupe;
    }));
  }, DELAI);
});

describe('le petit serveur lui-même', () => {
  it('arrêté pendant qu’il range un envoi : il repart avec tout ce qu’il a dit avoir reçu', async () => {
    const t = await troisPostes('petit serveur');
    const { equipe: modele, projet } = t;
    try {
      await t.bo.cree(projet, 'De Bo, déjà déposée');
      await tour(t.bo, t.ana, t.cleo);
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
      await chaque(total, (etape) => surCopie(modele, async (equipe, [ana, bo, cleo]) => {
        await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
        await equipe.armeServeur(etape);
        const { problem } = await bo.passage();
        const coupe = problem !== null;
        if (coupe) expect(problem).toMatchObject({ kind: 'unreachable' });
        // Ce que chacun croit déposé, le serveur l'a encore, avant que personne ne le lui redonne.
        const croit = `SELECT o.device_id AS deviceId, s.scope, s.seq, o.sha256 FROM team_sent s JOIN team_writer w JOIN team_ops o ON o.scope = s.scope AND o.seq = s.seq AND o.device_id = w.device_id`;
        const deposes = (await Promise.all([ana, bo].map((p) => p.lire<{ deviceId: string; scope: string; seq: number; sha256: string }>(croit)))).flat();
        expect(new Set(deposes.map((d) => d.deviceId)).size).toBe(2);
        await Promise.all([ana, bo, cleo].map((p) => p.tue()));
        await equipe.tueServeur();
        await equipe.demarreServeur();
        const gardes = await equipe.lotsServeur();
        for (const d of deposes) {
          const la = gardes.find((g) => g.deviceId === d.deviceId && g.scope === d.scope);
          expect(la?.seq ?? 0, d.scope).toBeGreaterThanOrEqual(d.seq);
          if (la?.seq === d.seq) expect(la.sha256, d.scope).toBe(d.sha256);
        }
        await Promise.all([ana, bo, cleo].map((p) => p.demarre()));
        await tour(ana, bo, cleo, ana, bo);
        await memeEtat(ana, bo, cleo);
        expect(await cleo.titres(projet)).toEqual(['De Bo', 'De Bo, déjà déposée', 'D’Ana', 'Écrire le cahier des charges']);
        return coupe;
      }));
    } finally {
      await modele.retire();
    }
  }, DELAI);
});
