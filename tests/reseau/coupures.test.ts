/**
 * Partage coupé puis rétabli : coupure franche (le serveur refuse) et muette (le serveur reste connecté mais ne répond plus).
 * La coupure passe par un relais (`relais.mjs`) placé devant le vrai serveur SMB : le client, lui, est celui du système.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { attendre, dire, dossierEssai, dossierLocal, LIEUX, noter, Poste, relais, retablir } from './montage';

const Mo = 1024 * 1024;
const PLAFOND = 240_000;
const COUPURES = [['franche', 'ferme'], ['muette', 'muet']] as const;

beforeEach(async () => void (await retablir()));
afterAll(async () => void (await relais('ouvert')));

/** Coupe quand le serveur a reçu au moins `octets` du fichier provisoire de `nom` (vu sur son disque). */
async function couperPendant(dossier: string, nom: string, octets: number, commande: 'ferme' | 'muet'): Promise<boolean> {
  const fin = Date.now() + 60_000;
  while (Date.now() < fin) {
    try {
      const provisoire = readdirSync(dossier).find((f) => f.startsWith(`${nom}.`) && f.endsWith('.project-os-tmp'));
      if (provisoire !== undefined && statSync(join(dossier, provisoire)).size >= octets) {
        await relais(commande);
        return true;
      }
    } catch {
      /* pas encore créé */
    }
    await attendre(2);
  }
  return false;
}

describe.each(COUPURES)('coupure %s', (nom, commande) => {
  it('pendant le remplacement d’un gros fichier, puis rétablissement', async () => {
    const d = dossierEssai('coupe');
    const p = await Poste.ouvrir();
    const cible = join(d.relaye, 'etat.bin');
    await p.faire('ecrire', { cible, lettre: 'A', taille: 3 * Mo });
    const ecriture = p.demander('ecrire', { cible, lettre: 'B', taille: 400 * Mo }, PLAFOND);
    const coupee = await couperPendant(d.serveur, 'etat.bin', 1, commande);
    expect(coupee).toBe(true);
    const r = await ecriture;
    const pendant = readFileSync(join(d.serveur, 'etat.bin'));
    noter(`Coupure ${nom} pendant une écriture : ce que dit l’application`, 'un échec, en moins de 30 s', dire(r), !r.ok && r.ms < 30_000);
    expect(r.ok).toBe(false);
    expect(pendant.length).toBe(3 * Mo);
    expect(pendant.every((o) => o === 65)).toBe(true);
    noter(`Coupure ${nom} pendant une écriture : l’ancien fichier`, 'intact', `intact ; dossier : ${readdirSync(d.serveur).join(', ')}`, true);
    const delai = await retablir();
    p.arreter();
    const q = await Poste.ouvrir();
    const reprise = await q.demander('ecrire', { cible, lettre: 'C', taille: 3 * Mo }, PLAFOND);
    noter(`Partage rétabli après une coupure ${nom} : écrire de nouveau`, 'réussi, sans reste', `partage de nouveau joignable en ${delai} ms ; ${dire(reprise)} ; dossier : ${readdirSync(d.serveur).join(', ')}`, reprise.ok && readdirSync(d.serveur).length === 1);
    q.arreter();
  });

  it('pendant le dépôt d’un fichier neuf (projet), puis nouveau dépôt du même nom', async () => {
    const d = dossierEssai('depot');
    const p = await Poste.ouvrir();
    const cible = join(d.relaye, 'projet.posprojet');
    const depot = p.demander('ecrireNouveau', { cible, lettre: 'A', taille: 400 * Mo }, PLAFOND);
    expect(await couperPendant(d.serveur, 'projet.posprojet', 1, commande)).toBe(true);
    const r = await depot;
    noter(`Coupure ${nom} pendant un dépôt`, 'un échec en moins de 30 s, aucun fichier sous le nom final', `${dire(r)} ; dossier : ${readdirSync(d.serveur).join(', ')}`, !r.ok && r.ms < 30_000 && !readdirSync(d.serveur).includes('projet.posprojet'));
    expect(readdirSync(d.serveur)).not.toContain('projet.posprojet');
    await retablir();
    p.arreter();
    const q = await Poste.ouvrir();
    const reprise = await q.demander('ecrireNouveau', { cible, lettre: 'B', taille: Mo }, PLAFOND);
    noter(`Partage rétabli après une coupure ${nom} : déposer de nouveau sous le même nom`, 'réussi', dire(reprise), reprise.ok);
    q.arreter();
  });

  it('contrôle « joignable », lecture et écriture pendant la coupure', async () => {
    const d = dossierEssai('sonde');
    writeFileSync(join(d.serveur, 'x.bin'), 'A'.repeat(10));
    const local = dossierLocal();
    writeFileSync(join(local.chemin, 'local.txt'), 'x');
    const postes = await Promise.all(Array.from({ length: 5 }, () => Poste.ouvrir()));
    await postes[0]!.faire('sonder', { dossier: d.relaye });
    await relais(commande);
    const [borne, sync, ecrire, presence, bouche] = await Promise.all([
      postes[0]!.demander('sonder', { dossier: d.relaye }, PLAFOND),
      postes[1]!.demander('sonderSync', { dossier: d.relaye }, PLAFOND),
      postes[2]!.demander('ecrire', { cible: join(d.relaye, 'y.bin'), lettre: 'A', taille: 10 }, PLAFOND),
      postes[3]!.demander('presence', { chemin: join(d.relaye, 'x.bin') }, PLAFOND),
      postes[4]!.demander('sonderPuisLireLocal', { dossier: d.relaye, fois: 4, local: join(local.chemin, 'local.txt') }, PLAFOND),
    ]);
    const dit = (r: typeof borne) => (r.ok ? `« ${r.valeur} » en ${r.ms} ms` : dire(r));
    noter(`Coupure ${nom} : contrôle « joignable » borné`, 'injoignable, en 6 s au plus', dit(borne), borne.ok && borne.valeur !== null && borne.ms < 6000);
    noter(`Coupure ${nom} : contrôle « joignable » d’avant une écriture (non borné)`, 'injoignable, en 6 s au plus', dit(sync), sync.ok && sync.valeur !== null && sync.ms < 6000);
    noter(`Coupure ${nom} : écrire un petit fichier`, 'refusé, en 30 s au plus', dire(ecrire), !ecrire.ok && ecrire.ms < 30_000);
    noter(`Coupure ${nom} : un fichier du partage est-il là ?`, 'injoignable, pas « absent » (ENOENT)', presence.ok ? `${presence.valeur} en ${presence.ms} ms` : dire(presence), presence.ok && presence.valeur !== 'ENOENT');
    noter(`Coupure ${nom} : lire un fichier du disque du poste après 4 contrôles sans réponse`, 'immédiat', bouche.ok ? `${bouche.valeur} ms d’attente` : dire(bouche), bouche.ok && bouche.valeur < 1000);
    // Le premier poste vit depuis avant la coupure : il doit revoir le partage sans être relancé.
    await relais('ouvert');
    const debut = Date.now();
    let revu = false;
    while (!revu && Date.now() - debut < 180_000) {
      const r = await postes[0]!.demander('sonder', { dossier: d.relaye }, 60_000);
      revu = r.ok && r.valeur === null;
      if (!revu) await attendre(500);
    }
    noter(`Coupure ${nom} : retour du partage`, 'de nouveau joignable sans relancer', revu ? `${Date.now() - debut} ms` : 'toujours injoignable après 180 s', revu);
    for (const p of postes) p.arreter();
    local.retirer();
  });
});

describe('coupures à des instants quelconques', () => {
  it('12 coupures franches pendant des remplacements : l’ancien fichier ou le nouveau, jamais un mélange', async () => {
    const d = dossierEssai('hasard');
    const taille = 2 * Mo;
    const cible = join(d.relaye, 'etat.bin');
    let entiers = 0;
    let restes = 0;
    let dits = 0;
    for (let i = 0; i < 12; i++) {
      const p = await Poste.ouvrir();
      await p.faire('ecrire', { cible, lettre: 'Z', taille });
      const boucle = p.demander('ecrireEnBoucle', { cible, taille, duree: 1500, pause: 0 }, PLAFOND);
      await attendre(200 + Math.random() * 900);
      await relais('ferme');
      const r = await boucle;
      if (r.ok && Object.keys(r.valeur.echecs).length > 0) dits++;
      const octets = readFileSync(join(d.serveur, 'etat.bin'));
      if (octets.length === taille && octets.every((o) => o === octets[0])) entiers++;
      restes += readdirSync(d.serveur).length - 1;
      p.arreter();
      await retablir();
    }
    noter('12 coupures franches à un instant quelconque pendant des remplacements', 'fichier toujours entier', `${entiers} fois entier sur 12, ${restes} fichier(s) provisoire(s) laissé(s), échec dit ${dits} fois`, entiers === 12);
    expect(entiers).toBe(12);
  });
});

describe('lettre du lecteur', () => {
  it('reste associée après toutes ces coupures', async () => {
    const p = await Poste.ouvrir();
    const r = await p.demander('lister', { dossier: LIEUX.relaye });
    noter('Lecteur associé après les coupures', 'utilisable sans le reconnecter', dire(r), r.ok);
    p.arreter();
  });
});
