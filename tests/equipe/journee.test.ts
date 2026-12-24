/**
 * Une journée d'équipe en accéléré (D-542) : trois ordinateurs travaillent en même temps, les échanges partent d'eux-mêmes, et l'on arrête net au
 * hasard un ordinateur, le serveur ou l'accès au dossier. À la fin, tous montrent la même chose, et rien de ce qui était enregistré ne manque.
 *
 * Plus long, à la main : `EQUIPE_MANCHES=60 EQUIPE_GRAINE=7 npx vitest run tests/equipe/journee.test.ts`.
 */
import { existsSync, renameSync } from 'node:fs';
import { setTimeout as attendre } from 'node:timers/promises';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { hasard } from '../helpers/hasard';
import { Arrete, LIEUX, memeEtat, retirerProgrammes, troisPostes, type Equipe, type Poste } from './postes';

const MANCHES = Number(process.env.EQUIPE_MANCHES ?? 6);
const GRAINE = Number(process.env.EQUIPE_GRAINE ?? 1);
const GESTES = 12;
/** Une demande d'échange toutes les 200 ms, comme une personne pressée. */
const RYTHME = 200;

let equipe: Equipe | null = null;
afterEach(async () => {
  await equipe?.retire();
  equipe = null;
});
afterAll(retirerProgrammes);

describe.each(LIEUX)('par un %s', (lieu) => {
  it('gestes au hasard, arrêts nets et coupures : le même état partout, rien de perdu', async () => {
    const h = hasard(GRAINE);
    const t = await troisPostes(lieu);
    ({ equipe } = t);
    const { projet } = t;
    const postes = equipe.postes;
    let graine = GRAINE * 1_000;
    const demarrer = (p: Poste): Promise<Poste> => p.demarre({ seul: RYTHME, graine: (graine += 1) });
    for (const p of postes) {
      await p.ferme();
      await demarrer(p);
    }
    /** Fiches dont l'application a dit qu'elles étaient enregistrées. */
    const enregistrees = new Map<string, string>();
    const travailler = async (p: Poste, manche: number): Promise<void> => {
      try {
        for (let i = 0; i < 3; i++) {
          const titre = `Manche ${manche}, ${i} de ${p.nom}`;
          enregistrees.set((await p.cree(projet, titre)).id, titre);
          await p.gestes(projet, GESTES / 3);
        }
      } catch (e) {
        if (!(e instanceof Arrete)) throw e;
      }
    };
    const { partage } = equipe;
    const ailleurs = `${partage}-debranche`;
    let arrets = 0;
    for (let manche = 0; manche < MANCHES; manche++) {
      const coupe = manche % 3 === 1;
      if (coupe && lieu === 'petit serveur') await equipe.tueServeur();
      if (coupe && lieu === 'dossier partagé') renameSync(partage, ailleurs);
      const victime = h.parmi(postes)!;
      const panne = async (): Promise<void> => {
        await attendre(h.nombre(900));
        await victime.tue();
        arrets += 1;
        await demarrer(victime);
      };
      await Promise.all([...postes.map((p) => travailler(p, manche)), panne()]);
      if (coupe && lieu === 'petit serveur') await equipe.demarreServeur();
      if (coupe && lieu === 'dossier partagé') {
        expect(existsSync(partage)).toBe(false);
        renameSync(ailleurs, partage);
      }
    }
    expect(arrets).toBe(MANCHES);

    // Plus personne ne touche à rien : les échanges finissent seuls.
    const calme = async (): Promise<boolean> => {
      const vues = await Promise.all(postes.map((p) => p.call('team.exchange')));
      if (vues.some((v) => v.toSend > 0 || v.waiting > 0 || v.problem !== null)) return false;
      const [un, ...autres] = (await Promise.all(postes.map((p) => p.etat()))).map((e) => JSON.stringify(e.partage));
      return autres.every((a) => a === un);
    };
    for (const fin = Date.now() + 60_000; !(await calme()) && Date.now() < fin; ) await attendre(300);
    await memeEtat(...postes);

    // Chaque fiche enregistrée a été créée une fois, et une seule, sur chaque ordinateur ; elle a pu être renommée ou supprimée depuis.
    for (const p of postes) {
      const nees = new Map((await p.lire<{ id: string; n: number }>("SELECT entity_id AS id, count(*) AS n FROM events WHERE entity_kind = 'item' AND action = 'created' GROUP BY entity_id")).map((l) => [l.id, l.n]));
      expect([...enregistrees].filter(([id]) => nees.get(id) !== 1), p.nom).toEqual([]);
      const refs = await p.lire<{ ref: string }>(`SELECT ref FROM items WHERE project_id = '${projet}' GROUP BY ref HAVING count(*) > 1`);
      expect(refs, p.nom).toEqual([]);
    }
    expect(equipe.ecrits().includes('Manche ')).toBe(false);
  }, 180_000 + MANCHES * 10_000);
});
