/** Une journée d'équipe en accéléré (D-542), partagée entre l'essai de tous les jours et celui du vrai partage réseau (`tests/reseau/`). */
import { setTimeout as attendre } from 'node:timers/promises';
import { expect } from 'vitest';
import { hasard } from '../helpers/hasard';
import { Arrete, memeEtat, type Equipe, type Poste } from './postes';

/** Une demande d'échange toutes les 200 ms, comme une personne pressée. */
const RYTHME = 200;
const FICHES = 3;
const GESTES = 4;

/**
 * Les trois ordinateurs travaillent en même temps, et les échanges partent d'eux-mêmes. À chaque manche, l'un d'eux s'arrête net au hasard puis
 * repart ; une manche sur trois se passe sans l'endroit des échanges (`couper`, puis `retablir`), et l'écran de ceux qui en sont privés (`touches`) le dit. À la fin, tous montrent la même chose, et chaque
 * fiche enregistrée est là, une seule fois.
 */
export async function journee(equipe: Equipe, projet: string, o: { manches: number; graine: number; couper: (manche: number) => Promise<{ touches: Poste[]; retablir: () => Promise<void> }>; calmeMs?: number }): Promise<void> {
  const h = hasard(o.graine);
  const { postes } = equipe;
  let graine = o.graine * 1_000;
  const demarrer = (p: Poste): Promise<Poste> => p.demarre({ seul: RYTHME, graine: (graine += 1) });
  for (const p of postes) {
    await p.ferme();
    await demarrer(p);
  }
  /** Fiches dont l'application a dit qu'elles étaient enregistrées. */
  const enregistrees = new Map<string, string>();
  const travailler = async (p: Poste, manche: number): Promise<void> => {
    try {
      for (let i = 0; i < FICHES; i++) {
        const titre = `Manche ${manche}, ${i} de ${p.nom}`;
        enregistrees.set((await p.cree(projet, titre)).id, titre);
        await p.gestes(projet, GESTES);
      }
    } catch (e) {
      if (!(e instanceof Arrete)) throw e;
    }
  };
  const panne = async (): Promise<void> => {
    const victime = h.parmi(postes)!;
    await attendre(h.nombre(900));
    await victime.tue();
    await demarrer(victime);
  };
  let coupures = 0;
  for (let manche = 0; manche < o.manches; manche++) {
    const coupure = manche % 3 === 1 ? await o.couper(manche) : null;
    await Promise.all([...postes.map((p) => travailler(p, manche)), panne()]);
    if (coupure) {
      // La coupure a vraiment eu lieu : sans cela, l'essai ne prouverait rien.
      const vue = async (): Promise<unknown[]> => Promise.all(coupure.touches.map(async (p) => (await p.call('team.exchange')).problem?.kind ?? null));
      for (const fin = Date.now() + (o.calmeMs ?? 60_000); (await vue()).some((k) => k !== 'unreachable') && Date.now() < fin; ) await attendre(200);
      expect(await vue()).toEqual(coupure.touches.map(() => 'unreachable'));
      coupures += 1;
      await coupure.retablir();
    }
  }

  expect(coupures).toBe(Math.floor((o.manches + 1) / 3));

  // Plus personne ne touche à rien : les échanges finissent seuls.
  const calme = async (): Promise<boolean> => {
    const vues = await Promise.all(postes.map((p) => p.call('team.exchange')));
    if (vues.some((v) => v.toSend > 0 || v.waiting > 0 || v.problem !== null)) return false;
    const [un, ...autres] = (await Promise.all(postes.map((p) => p.etat()))).map((e) => JSON.stringify(e.partage));
    return autres.every((a) => a === un);
  };
  for (const fin = Date.now() + (o.calmeMs ?? 60_000); !(await calme()) && Date.now() < fin; ) await attendre(300);
  await memeEtat(...postes);

  // Créée une fois, et une seule, sur chaque ordinateur ; elle a pu être renommée ou supprimée depuis.
  for (const p of postes) {
    const nees = new Map((await p.lire<{ id: string; n: number }>("SELECT entity_id AS id, count(*) AS n FROM events WHERE entity_kind = 'item' AND action = 'created' GROUP BY entity_id")).map((l) => [l.id, l.n]));
    expect([...enregistrees].filter(([id]) => nees.get(id) !== 1), p.nom).toEqual([]);
    expect(await p.lire(`SELECT ref FROM items WHERE project_id = '${projet}' GROUP BY ref HAVING count(*) > 1`), p.nom).toEqual([]);
  }
  // Les temps voyagent à part : chacun en a envoyé.
  expect(await postes[0]!.lire("SELECT DISTINCT device_id FROM team_ops WHERE scope LIKE 'time.%'")).toHaveLength(postes.length);
  expect(enregistrees.size).toBeGreaterThan(o.manches * FICHES);
  expect(equipe.ecrits().includes('Manche ')).toBe(false);
}
