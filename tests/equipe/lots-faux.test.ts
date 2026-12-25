/**
 * Quelqu'un écrit à l'endroit des échanges, ou triche depuis un ordinateur admis (D-542) : un lot réécrit, rejoué, signé par un autre ou au-delà des
 * droits de son auteur est refusé sur chaque ordinateur. Les fichiers sont ceux que l'application a déposés, retouchés sur le disque.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pairFrom, signBytes } from '../../src/backend/modules/team/keys/curves';
import { teamSignedText, type TeamEnvelope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { LIEUX, membre, memeEtat, profil, retirerEquipes, retirerProgrammes, tour, troisPostes, type Equipe, type Etat, type Poste } from './postes';
import { Rangement } from './rangement';

let equipe: Equipe;
let ana: Poste;
let bo: Poste;
let cleo: Poste;
let projet: string;
let chezBo: Rangement;
let chezCleo: Rangement;
afterEach(retirerEquipes);
afterAll(retirerProgrammes);

/** Le petit serveur est arrêté pendant qu'on touche à ses fichiers, comme le ferait qui a la main sur sa machine. */
async function intrusion(faire: () => void): Promise<void> {
  await equipe.tueServeur();
  faire();
  await equipe.demarreServeur();
}
/** Un caractère du contenu chiffré changé. */
const retouche = (data: string): string => `${data.slice(0, 40)}${data[40] === 'A' ? 'B' : 'A'}${data.slice(41)}`;

describe.each(LIEUX)('par un %s', (lieu) => {
  const DEPART = 'Écrire le cahier des charges';
  beforeEach(async () => {
    ({ equipe, ana, bo, cleo, projet } = await troisPostes(lieu));
    await bo.cree(projet, 'De Bo, reçue');
    await tour(bo, ana, cleo);
    [chezBo, chezCleo] = [await Rangement.de(bo), await Rangement.de(cleo)];
    // Les autres sont éteints : le petit serveur les aurait prévenus aussitôt.
    await Promise.all([ana, cleo].map((p) => p.ferme()));
    await bo.cree(projet, 'De Bo, touchée en route');
    await bo.echange();
  }, 60_000);

  /** Personne ne montre le faux, tous montrent la même chose, et ce que chacun fait ensuite continue de passer. */
  async function refuse(visibles: string[]): Promise<Etat[]> {
    await Promise.all([ana, cleo].filter((p) => !p.enVie).map((p) => p.demarre()));
    for (const p of [ana, cleo]) await p.passage();
    await ana.cree(projet, 'D’Ana, ensuite');
    for (const p of [ana, cleo, ana]) await p.passage();
    for (const p of [ana, cleo]) expect(await p.titres(projet), p.nom).toEqual(['D’Ana, ensuite', DEPART, ...visibles].sort());
    const etats = await Promise.all([ana, cleo].map((p) => p.etat()));
    expect(etats[1]!.partage).toEqual(etats[0]!.partage);
    for (const e of etats) expect(e).toMatchObject({ attentes: [], liens: [], sain: [{ integrity_check: 'ok' }] });
    return etats;
  }
  /** L'écran le dit, et le vrai lot remis en place arrive partout. */
  async function ditPuisRepare(vrai: Buffer): Promise<void> {
    for (const p of [ana, cleo]) expect(await p.passage(), p.nom).toMatchObject({ problem: { kind: 'damaged' } });
    await intrusion(() => chezBo.remplacerDernier(vrai));
    await tour(ana, cleo, bo, ana);
    await memeEtat(ana, bo, cleo);
    expect(await cleo.titres(projet)).toContain('De Bo, touchée en route');
  }

  it('un lot réécrit', async () => {
    const vrai = chezBo.lots().at(-1)!;
    await intrusion(() => {
      const lot = JSON.parse(vrai.toString()) as TeamEnvelope;
      chezBo.remplacerDernier(Buffer.from(canonicalJson({ ...lot, data: retouche(lot.data) })));
    });
    await refuse(['De Bo, reçue']);
    await ditPuisRepare(vrai);
  }, 60_000);

  it('un lot rejoué : à une autre place de la même suite, et sous le nom d’un autre ordinateur', async () => {
    const lots = chezBo.lots();
    let enlever = (): void => undefined;
    await intrusion(() => {
      chezBo.remplacerDernier(lots.at(-2)!);
      enlever = chezCleo.ajouter(lots.at(-2)!);
    });
    await refuse(['De Bo, reçue']);
    // La suite de Bo ne se lit plus : l'écran le dit.
    for (const p of [ana, cleo]) expect(await p.passage(), p.nom).toMatchObject({ problem: { kind: 'damaged' } });
    // Les vrais fichiers remis en place, tout repart, l'envoi de Cléo compris.
    await cleo.cree(projet, 'De Cléo, ensuite');
    await intrusion(() => {
      enlever();
      chezBo.remplacerDernier(lots.at(-1)!);
    });
    for (const p of [cleo, bo, ana, cleo]) await p.passage();
    await tour(ana, cleo, bo, ana);
    await memeEtat(ana, bo, cleo);
    for (const p of [ana, bo]) expect(await p.titres(projet), p.nom).toEqual(expect.arrayContaining(['De Bo, touchée en route', 'De Cléo, ensuite', 'D’Ana, ensuite']));
  }, 60_000);

  it('un lot signé par une autre personne de l’équipe', async () => {
    const vrai = chezBo.lots().at(-1)!;
    const coffre = JSON.parse(readFileSync(join(equipe.racine, 'Cléo-coffre.json'), 'utf8')) as [string, string][];
    const cle = pairFrom('ed25519', (JSON.parse(coffre.find(([k]) => k.startsWith('team/device.'))![1]) as { signing: string }).signing);
    await intrusion(() => {
      const { signature: _, data, ...lot } = JSON.parse(vrai.toString()) as TeamEnvelope;
      const signe = signBytes(cle, Buffer.from(teamSignedText({ ...lot, data: createHash('sha256').update(data).digest('hex') })));
      chezBo.remplacerDernier(Buffer.from(canonicalJson({ ...lot, data, signature: signe })));
    });
    await refuse(['De Bo, reçue']);
    await ditPuisRepare(vrai);
  }, 60_000);

  it('des gestes au-delà des droits, faits par un ordinateur qui ne se contrôle plus', async () => {
    await Promise.all([ana, cleo].map((p) => p.demarre()));
    await tour(ana, cleo);
    await ana.call('team.setAccess', { projectId: projet, memberId: await membre(bo), access: await profil(ana, 'Lecture') });
    await tour(ana, bo);
    await bo.triche(`UPDATE items SET title = 'Détournée' WHERE title = '${DEPART}'`, "UPDATE items SET deleted_at = updated_at WHERE title = 'De Bo, reçue'", "UPDATE projects SET name = 'Détourné'");
    await bo.passage();
    const [vuAna, vuCleo] = await refuse(['De Bo, reçue', 'De Bo, touchée en route']);
    // Les trois lots sont refusés, un par un, et pour la même raison partout.
    expect(vuAna!.refuses).toHaveLength(3);
    expect(vuCleo!.refuses).toEqual(vuAna!.refuses);
    expect(await ana.lire('SELECT name FROM projects')).toEqual([{ name: 'Site public' }]);
  }, 60_000);
});
