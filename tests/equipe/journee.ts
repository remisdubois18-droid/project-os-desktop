/** Une journée d'équipe en accéléré (D-542), partagée entre l'essai de tous les jours et celui du vrai partage réseau (`tests/reseau/`). */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';
import { expect } from 'vitest';
import { hasard } from '../helpers/hasard';
import { Arrete, memeEtat, type Equipe, type Poste } from './postes';

/** Une demande d'échange toutes les 200 ms, comme une personne pressée. */
const RYTHME = 200;
const FICHES = 3;
const GESTES = 4;
/** Ce que les gestes écrivent dans un fichier ; autre chose dit pourquoi il ne se lit pas. */
const LU = /^(Dépôt|Texte) \d+ de /;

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
  // L'un d'eux range ses documents en clair dans un dossier à lui, les autres dans le magasin chiffré.
  const documents = join(equipe.racine, 'documents');
  mkdirSync(documents, { recursive: true });
  await postes.at(-1)!.call('documents.setFolder', { folderPath: documents });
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
  // Une journée courte peut ne tirer aucun fichier ni aucun temps sur un ordinateur : ce que la fin compte est fait à coup sûr.
  for (const p of postes) await p.gestesCertains(projet);

  // Plus personne ne touche à rien : les échanges finissent seuls.
  const calme = async (): Promise<boolean> => {
    const vues = await Promise.all(postes.map((p) => p.call('team.exchange')));
    if (vues.some((v) => v.toSend > 0 || v.waiting > 0 || v.problem !== null)) return false;
    const [un, ...autres] = (await Promise.all(postes.map((p) => p.etat()))).map((e) => JSON.stringify(e.partage));
    return autres.every((a) => a === un);
  };
  for (const fin = Date.now() + (o.calmeMs ?? 60_000); !(await calme()) && Date.now() < fin; ) await attendre(300);
  await memeEtat(...postes);

  // Chaque version et chaque fichier joint se lit partout, avec le même contenu. Il suit les lots : un passage de plus peut être nécessaire.
  const contenus = async (): Promise<Record<string, string>[]> => Promise.all(postes.map((p) => p.fichiers(projet)));
  const lisibles = (tous: Record<string, string>[]): boolean => tous.every((c) => JSON.stringify(c) === JSON.stringify(tous[0]) && Object.values(c).every((x) => LU.test(x)));
  for (const fin = Date.now() + (o.calmeMs ?? 60_000); !lisibles(await contenus()) && Date.now() < fin; ) await attendre(300);
  const [ici, ...ailleurs] = await contenus();
  // Dit à part, ordinateur par ordinateur : un fichier qui manque à un seul n'a pas la même cause qu'un fichier qui manque à tous.
  const illisibles = [ici!, ...ailleurs].flatMap((c, n) => Object.entries(c).filter(([, x]) => !LU.test(x)).map(([quoi, x]) => `${postes[n]!.nom} : ${quoi} : ${x}`));
  expect(illisibles).toEqual([]);
  for (const la of ailleurs) expect(la).toEqual(ici);
  expect(Object.keys(ici!).length).toBeGreaterThan(postes.length);
  // Une version vient toujours après celle dont elle est partie : sinon un ancien texte redeviendrait la version en cours.
  expect(await postes[0]!.lire('SELECT v.document_id, v.version, b.version AS partie_de FROM document_versions v JOIN document_versions b ON b.id = v.made_from WHERE b.document_id = v.document_id AND b.version >= v.version')).toEqual([]);

  // Créée une fois, et une seule, sur chaque ordinateur ; elle a pu être renommée ou supprimée depuis.
  for (const p of postes) {
    const nees = new Map((await p.lire<{ id: string; n: number }>("SELECT entity_id AS id, count(*) AS n FROM events WHERE entity_kind = 'item' AND action = 'created' GROUP BY entity_id")).map((l) => [l.id, l.n]));
    expect([...enregistrees].filter(([id]) => nees.get(id) !== 1).map((f) => `${JSON.stringify(f)} : ${nees.get(f[0]) ?? 0} création au Journal`), p.nom).toEqual([]);
    expect(await p.lire(`SELECT ref FROM items WHERE project_id = '${projet}' GROUP BY ref HAVING count(*) > 1`), p.nom).toEqual([]);
  }
  // Les temps voyagent à part : chacun en a envoyé.
  expect(await postes[0]!.lire("SELECT DISTINCT device_id FROM team_ops WHERE scope LIKE 'time.%'")).toHaveLength(postes.length);
  expect(enregistrees.size).toBeGreaterThan(o.manches * FICHES);
  expect(equipe.ecrits().includes('Manche ')).toBe(false);
}
