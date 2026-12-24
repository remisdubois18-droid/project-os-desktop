/**
 * Quelqu'un écrit à l'endroit des échanges, ou triche depuis un ordinateur admis (D-542) : un lot réécrit, rejoué, signé par un autre ou au-delà des
 * droits de son auteur est refusé sur chaque ordinateur. Les fichiers sont ceux que l'application a déposés, retouchés sur le disque.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pairFrom, signBytes } from '../../src/backend/modules/team/keys/curves';
import { openContainer, packContainer, parseMarker, runName, runsOf, TEAM_DIR, TEAM_MARKER } from '../../src/backend/modules/team/transport/folder/layout';
import { teamSignedText, type TeamEnvelope } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { LIEUX, membre, memeEtat, profil, retirerProgrammes, tour, troisPostes, type Equipe, type Etat, type Poste } from './postes';

let equipe: Equipe;
let ana: Poste;
let bo: Poste;
let cleo: Poste;
let projet: string;
let chezBo: Rangement;
let chezCleo: Rangement;
afterEach(() => equipe?.retire());
afterAll(retirerProgrammes);

/** Lots d'un ordinateur dans la portée du projet, tels qu'ils sont rangés. */
class Rangement {
  private readonly base = join(equipe.partage, TEAM_DIR);
  readonly portee: string;
  constructor(readonly ordinateur: string) {
    const auteur = readdirSync(this.base).flatMap((d) => (d === TEAM_MARKER ? [] : readdirSync(join(this.base, d)))).find((d) => d.startsWith('project.'));
    this.portee = auteur!;
  }
  private get dossier(): string {
    return join(this.base, this.ordinateur, this.portee);
  }
  private de = (name: string) => ({ teamId: (parseMarker(readFileSync(join(this.base, TEAM_MARKER), 'utf8')) as { teamId: string }).teamId, deviceId: this.ordinateur, scope: this.portee, name });
  lots(): Buffer[] {
    return runsOf(readdirSync(this.dossier)).flatMap((r) => (openContainer(this.de(r.name), readFileSync(join(this.dossier, r.name))) ?? []).map((x) => Buffer.from(x!)));
  }
  /** Le dernier fichier de lots, dont le dernier lot devient `lot` ; les empreintes du fichier sont refaites. */
  remplacerDernier(lot: Uint8Array): void {
    const { name } = runsOf(readdirSync(this.dossier)).at(-1)!;
    const chemin = join(this.dossier, name);
    const lots = openContainer(this.de(name), readFileSync(chemin))! as Uint8Array[];
    writeFileSync(chemin, Buffer.concat(packContainer(this.de(name), [...lots.slice(0, -1), lot])));
  }
  /** Un lot de plus à la suite. */
  ajouter(lot: Uint8Array): void {
    mkdirSync(this.dossier, { recursive: true });
    const n = (runsOf(readdirSync(this.dossier)).at(-1)?.to ?? 0) + 1;
    writeFileSync(join(this.dossier, runName(n, n)), Buffer.concat(packContainer(this.de(runName(n, n)), [lot])));
  }
}
const rangement = async (p: Poste): Promise<Rangement> => new Rangement((await p.etat()).ordinateur!);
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
    [chezBo, chezCleo] = [await rangement(bo), await rangement(cleo)];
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
    await intrusion(() => {
      const lots = chezBo.lots();
      chezBo.remplacerDernier(lots.at(-2)!);
      chezCleo.ajouter(lots.at(-2)!);
    });
    await refuse(['De Bo, reçue']);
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
