/**
 * Écritures, renommages, verrou, noms et droits sur un vrai partage réseau (SMB), avec les fonctions du produit.
 * Un écart est relevé dans le tableau (`noter`) ; une donnée perdue ou mélangée fait échouer l'essai (`expect`).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { portableFileName } from '../../src/core/domain/archive-paths';
import { attendre, dire, dossierEssai, dossierLocal, LIEUX, mediane, noter, Poste, relais, semer, tenirOuvert, WINDOWS } from './montage';

const Mo = 1024 * 1024;
let a: Poste;
let b: Poste;
beforeAll(async () => {
  await relais('ouvert');
  a = await Poste.ouvrir();
  b = await Poste.ouvrir();
});
afterAll(() => {
  a?.arreter();
  b?.arreter();
});

describe('écriture sûre d’un fichier', () => {
  it('fichier neuf, puis remplacement, par chaque adresse du partage', async () => {
    for (const [nom, cle] of [['adresse réseau', 'a'], ['lecteur associé', 'relaye']] as const) {
      const d = dossierEssai('ecrire');
      const cible = join(d[cle], 'note.bin');
      const neuf = await a.demander('ecrire', { cible, lettre: 'A', taille: Mo });
      const remplace = await a.demander('ecrire', { cible, lettre: 'B', taille: Mo });
      const lu = await b.faire('verifier', { chemin: join(d.b, 'note.bin'), taille: Mo });
      const restes = readdirSync(d.serveur);
      expect(lu.entier).toBe('B');
      noter(`Écrire un fichier de 1 Mo puis le remplacer (${nom})`, 'réussi, un seul fichier, contenu du second', `neuf : ${dire(neuf)} ; remplacé : ${dire(remplace)} ; dossier : ${restes.join(', ')}`, neuf.ok && remplace.ok && restes.length === 1);
    }
  });

  it('publication sans remplacer (dépôt d’un projet) : un fichier déjà là n’est jamais écrasé', async () => {
    const d = dossierEssai('publier');
    const cible = join(d.a, 'etat.posprojet');
    const premier = await a.demander('ecrireNouveau', { cible, lettre: 'A', taille: Mo });
    const second = await b.demander('ecrireNouveau', { cible: join(d.b, 'etat.posprojet'), lettre: 'B', taille: Mo });
    expect(readFileSync(join(d.serveur, 'etat.posprojet'))[0]).toBe(65);
    noter('Déposer un fichier neuf, puis un second du même nom depuis l’autre poste', 'le second est refusé, le premier intact', `premier : ${dire(premier)} ; second : ${dire(second)}`, premier.ok && !second.ok && second.code === 'CONFLICT');
  });

  it('un poste remplace 15 s durant un fichier que l’autre relit sans arrêt', async () => {
    const d = dossierEssai('relire');
    const taille = 256 * 1024;
    await a.faire('ecrire', { cible: join(d.a, 'etat.bin'), lettre: 'A', taille });
    const [ecritures, lectures] = await Promise.all([
      a.faire('ecrireEnBoucle', { cible: join(d.a, 'etat.bin'), taille, duree: 15_000 }),
      b.faire('relire', { chemin: join(d.b, 'etat.bin'), taille, duree: 15_000 }),
    ]);
    noter('Remplacer un fichier pendant que l’autre poste le lit', 'aucune lecture tronquée ou mélangée', `${ecritures.ecrites} remplacements (échecs : ${JSON.stringify(ecritures.echecs)}, le plus long ${ecritures.plusLongue} ms) ; ${lectures.lectures} lectures, ${lectures.abimees} abîmée(s), refus : ${JSON.stringify(lectures.refus)}`, lectures.abimees === 0);
    expect(lectures.abimees).toBe(0);
    expect(lectures.lectures).toBeGreaterThan(10);
  });

  it('deux postes remplacent le même fichier en même temps', async () => {
    const d = dossierEssai('double');
    const taille = 256 * 1024;
    const [x, y] = await Promise.all([
      a.faire('ecrireEnBoucle', { cible: join(d.a, 'etat.bin'), taille, duree: 10_000 }),
      b.faire('ecrireEnBoucle', { cible: join(d.b, 'etat.bin'), taille, duree: 10_000 }),
    ]);
    const fin = await a.faire('verifier', { chemin: join(d.a, 'etat.bin'), taille });
    noter('Deux postes écrivent le même fichier en même temps', 'fichier final entier (l’un ou l’autre)', `final entier : ${fin.entier !== null} ; poste 1 : ${x.ecrites} écrits, échecs ${JSON.stringify(x.echecs)} ; poste 2 : ${y.ecrites} écrits, échecs ${JSON.stringify(y.echecs)} ; dossier : ${readdirSync(d.serveur).join(', ')}`, fin.entier !== null);
    expect(fin.entier).not.toBeNull();
  });
});

describe('renommage d’un dossier', () => {
  it('dossier de 50 fichiers, cible libre, vide ou occupée, fichier ouvert dedans', async () => {
    const d = dossierEssai('dossiers');
    const neuf = (nom: string, n = 50) => semer(join(d.serveur, nom), n, 1000);
    neuf('un');
    const simple = await a.demander('renommer', { de: join(d.a, 'un'), vers: join(d.a, 'deux') });
    noter('Renommer un dossier de 50 fichiers', 'réussi, 50 fichiers sous le nouveau nom', `${dire(simple)} ; ${existsSync(join(d.serveur, 'deux')) ? readdirSync(join(d.serveur, 'deux')).length : 0} fichiers`, simple.ok);

    mkdirSync(join(d.serveur, 'vide'));
    const surVide = await a.demander('renommerBrut', { de: join(d.a, 'deux'), vers: join(d.a, 'vide') });
    noter('Renommer un dossier par-dessus un dossier vide', 'réussi ou refusé, rien de perdu', dire(surVide), 'mesure');
    neuf('plein', 1);
    const source = surVide.ok ? 'vide' : 'deux';
    const surPlein = await a.demander('renommerBrut', { de: join(d.a, source), vers: join(d.a, 'plein') });
    noter('Renommer un dossier par-dessus un dossier non vide', 'refusé (le verrou en dépend)', dire(surPlein), !surPlein.ok);
    expect(readdirSync(join(d.serveur, 'plein'))).toHaveLength(1);

    await b.faire('ouvrir', { chemin: join(d.b, source, 'piece-001.bin') });
    const occupe = await a.demander('renommer', { de: join(d.a, source), vers: join(d.a, 'trois') });
    await b.faire('fermer', { chemin: join(d.b, source, 'piece-001.bin') });
    noter('Renommer un dossier dont l’autre poste lit un fichier', 'réussi, ou refusé avec le dossier intact', dire(occupe), 'mesure');
    const apres = occupe.ok ? 'trois' : source;
    expect(readdirSync(join(d.serveur, apres))).toHaveLength(50);
    if (!occupe.ok) {
      const encore = await a.demander('renommer', { de: join(d.a, source), vers: join(d.a, 'trois') });
      noter('Recommencer après la fermeture du fichier', 'réussi', dire(encore), encore.ok);
    }
  });
});

describe('retrait d’un fichier', () => {
  it('version en lecture seule, puis fichier que l’autre poste lit encore', async () => {
    const d = dossierEssai('retrait');
    await a.faire('ecrireVersion', { cible: join(d.a, 'v1.bin'), lettre: 'A', taille: 1000 });
    const fige = await a.demander('retirer', { chemin: join(d.a, 'v1.bin') });
    noter('Retirer une version rangée en lecture seule', 'réussi', dire(fige), fige.ok);
    await a.faire('ecrire', { cible: join(d.a, 'lu.bin'), lettre: 'A', taille: 1000 });
    await b.faire('ouvrir', { chemin: join(d.b, 'lu.bin') });
    const retire = await a.demander('retirer', { chemin: join(d.a, 'lu.bin') });
    const etat = await a.faire<string>('presence', { chemin: join(d.a, 'lu.bin') });
    const memeNom = await a.demander('ecrire', { cible: join(d.a, 'lu.bin'), lettre: 'B', taille: 1000 });
    noter('Retirer un fichier que l’autre poste lit encore, puis réécrire sous le même nom', 'retiré, nom libre tout de suite', `retrait : ${dire(retire)} ; ensuite : ${etat} ; même nom : ${dire(memeNom)}`, retire.ok && memeNom.ok);
    await b.faire('fermer', { chemin: join(d.b, 'lu.bin') });
    const apres = await a.demander('ecrire', { cible: join(d.a, 'lu.bin'), lettre: 'C', taille: 1000 });
    noter('Même nom, une fois la lecture finie', 'réussi', dire(apres), apres.ok);
  });
});

describe('verrou de l’Espace de travail', () => {
  it('deux postes se disputent le même verrou 20 s : jamais tenu par les deux', async () => {
    const d = dossierEssai('verrou');
    const local = dossierLocal();
    const args = (poste: string, dossier: string) => ({ poste, chemin: join(dossier, '.project-os.lock'), arbitre: join(local.chemin, 'arbitre'), duree: 20_000 });
    const [x, y] = await Promise.all([a.faire('courseVerrou', args('poste-1', d.a)), b.faire('courseVerrou', args('poste-2', d.b))]);
    local.retirer();
    noter('Deux postes prennent et rendent le même verrou sans arrêt', 'jamais tenu par les deux à la fois', `pris ${x.pris} et ${y.pris} fois, refusé ${x.refuses} et ${y.refuses} fois, tenu à deux : ${x.ensemble + y.ensemble} ; autres erreurs : ${JSON.stringify(x.autres)} ${JSON.stringify(y.autres)} ; restes : ${readdirSync(d.serveur).length}`, x.ensemble + y.ensemble === 0);
    expect(x.pris + y.pris).toBeGreaterThan(20);
    expect(x.ensemble + y.ensemble).toBe(0);
  });

  it('verrou tenu, vu, repris, puis perdu par le premier poste', async () => {
    const d = dossierEssai('reprise');
    const [cheminA, cheminB] = [join(d.a, '.project-os.lock'), join(d.b, '.project-os.lock')];
    let manques = 0;
    for (let i = 0; i < 20; i++) {
      await b.faire('presence', { chemin: cheminB }); // le poste 2 vient de voir « pas de verrou »
      await a.faire('prendreVerrou', { chemin: cheminA, poste: 'poste-1' });
      const r = await b.demander('prendreVerrou', { chemin: cheminB, poste: 'poste-2' });
      if (r.ok) {
        manques++;
        await b.faire('rendreVerrou', { chemin: cheminB });
      }
      await a.faire('rendreVerrou', { chemin: cheminA });
    }
    noter('Ouvrir juste après que l’autre poste a pris le verrou (20 fois)', 'toujours refusé', `${20 - manques} refus sur 20`, manques === 0);
    expect(manques).toBe(0);
    await a.faire('prendreVerrou', { chemin: cheminA, poste: 'poste-1' });
    const refus = await b.demander('prendreVerrou', { chemin: cheminB, poste: 'poste-2' });
    await b.faire('prendreVerrou', { chemin: cheminB, poste: 'poste-2', reprise: { host: refus.details.host, since: refus.details.since } });
    const repris = Date.now();
    let perdu: number | null = null;
    while (Date.now() - repris < 30_000) {
      if (!(await a.faire<boolean>('tientVerrou', { chemin: cheminA }))) {
        perdu = Date.now() - repris;
        break;
      }
      await attendre(20);
    }
    noter('Reprise du verrou par le poste 2 : quand le poste 1 le sait-il ?', 'tout de suite', perdu === null ? 'jamais en 30 s' : `${perdu} ms`, perdu !== null && perdu < 1000);
    await b.faire('rendreVerrou', { chemin: cheminB });
  });
});

describe('retard entre deux postes', () => {
  it('ce que l’un écrit, remplace, renomme ou retire, vu par l’autre', async () => {
    const mesures: Record<string, (number | null)[]> = { 'fichier neuf, cherché par son nom': [], 'fichier neuf, dans la liste du dossier': [], 'fichier remplacé (contenu)': [], 'fichier remplacé (taille)': [], 'dossier renommé': [], 'fichier retiré ou renommé': [] };
    const guetter = async (nom: string, vu: Record<string, unknown>, agir: () => Promise<unknown>) => {
      const attente = b.faire<number | null>('guetter', { delai: 40_000, ...vu });
      await attendre(400);
      await agir();
      const fait = Date.now();
      const heure = await attente;
      mesures[nom]!.push(heure === null ? null : Math.max(0, heure - fait));
    };
    for (let i = 0; i < 8; i++) {
      const d = dossierEssai('retard');
      const [fa, fb] = [join(d.a, 'x.bin'), join(d.b, 'x.bin')];
      await guetter('fichier neuf, cherché par son nom', { quoi: 'present', chemin: fb }, () => a.faire('ecrire', { cible: fa, lettre: 'A', taille: 1000 }));
      await guetter('fichier neuf, dans la liste du dossier', { quoi: 'liste', dossier: d.b, nom: 'y.bin' }, () => a.faire('ecrire', { cible: join(d.a, 'y.bin'), lettre: 'A', taille: 1000 }));
      await guetter('fichier remplacé (contenu)', { quoi: 'lettre', chemin: fb, lettre: 'B' }, () => a.faire('ecrire', { cible: fa, lettre: 'B', taille: 1000 }));
      await guetter('fichier remplacé (taille)', { quoi: 'taille', chemin: fb, taille: 2000 }, () => a.faire('ecrire', { cible: fa, lettre: 'C', taille: 2000 }));
      mkdirSync(join(d.serveur, 'ancien'));
      await guetter('dossier renommé', { quoi: 'present', chemin: join(d.b, 'nouveau') }, () => a.faire('renommer', { de: join(d.a, 'ancien'), vers: join(d.a, 'nouveau') }));
      await guetter('fichier retiré ou renommé', { quoi: 'absent', chemin: fb }, () => a.faire('renommer', { de: fa, vers: join(d.a, 'z.bin') }));
    }
    for (const [nom, v] of Object.entries(mesures)) {
      const vus = v.filter((x): x is number => x !== null);
      noter(`Retard : ${nom}`, 'moins de 1 s', vus.length === 0 ? 'jamais vu en 40 s' : `médiane ${mediane(vus)} ms, au plus ${Math.max(...vus)} ms${vus.length < v.length ? `, jamais vu ${v.length - vus.length} fois` : ''}`, vus.length === v.length && Math.max(...vus) < 1000);
    }
  });
});

describe('fichier tenu ouvert par un autre programme', () => {
  it.runIf(WINDOWS)('trois façons de tenir un fichier sous Windows', async () => {
    for (const [partage, sens] of [['None', 'fermé à tous'], ['Read', 'comme Word : les autres peuvent lire'], ['ReadWriteDelete', 'tout permis']] as const) {
      const d = dossierEssai('tenu');
      const cible = join(d.a, 'rapport.docx');
      await a.faire('ecrire', { cible, lettre: 'A', taille: 100_000 });
      const lacher = await tenirOuvert(join(d.b, 'rapport.docx'), partage);
      const lecture = await a.demander('verifier', { chemin: cible, taille: 100_000 });
      const remplace = await a.demander('ecrire', { cible, lettre: 'B', taille: 100_000 });
      const dossier = await a.demander('renommer', { de: d.a, vers: `${d.a}-bis` });
      if (dossier.ok) await a.faire('renommer', { de: `${d.a}-bis`, vers: d.a });
      await lacher();
      const restes = readdirSync(d.serveur);
      const etat = await a.faire('verifier', { chemin: cible, taille: 100_000 });
      expect(etat.entier).toBe(remplace.ok ? 'B' : 'A');
      noter(`Fichier tenu ouvert (${sens}) : le lire`, partage === 'None' ? 'refusé' : 'réussi', dire(lecture), lecture.ok === (partage !== 'None'));
      noter(`Fichier tenu ouvert (${sens}) : le remplacer`, 'remplacé, ou refusé avec l’ancien fichier intact et sans reste', `${dire(remplace)} ; dossier : ${restes.join(', ')}`, restes.length === 1);
      noter(`Fichier tenu ouvert (${sens}) : renommer son dossier`, 'refusé, dossier intact', dire(dossier), 'mesure');
      const apres = await a.demander('ecrire', { cible, lettre: 'C', taille: 100_000 });
      noter(`Fichier relâché (${sens}) : le remplacer`, 'réussi', dire(apres), apres.ok);
    }
  });
});

describe('noms et chemins', () => {
  it('accents, majuscules, noms interdits', async () => {
    const d = dossierEssai('noms');
    for (const titre of ['Étude été – « œuvre » n° 1', 'CON', 'a:b?c*d', 'fin.', 'emoji 📁 dossier']) {
      const nom = `${portableFileName(titre, 'document', 60)}.txt`;
      const r = await a.demander('ecrire', { cible: join(d.a, nom), lettre: 'A', taille: 10 });
      const vu = (await b.faire<string[]>('lister', { dossier: d.b })).includes(nom);
      noter(`Nom « ${titre} » passé par le nettoyage du produit`, 'écrit et relu sous le même nom', `« ${nom} » : ${dire(r)} ; vu par l’autre poste : ${vu}`, r.ok && vu);
    }
    const nfc = 'été.txt'.normalize('NFC');
    const nfd = 'été.txt'.normalize('NFD');
    await a.faire('ecrire', { cible: join(d.a, nfc), lettre: 'A', taille: 10 });
    await a.demander('ecrire', { cible: join(d.a, nfd), lettre: 'B', taille: 10 });
    noter('« été » écrit de deux façons (accent en un signe, ou lettre + accent)', 'mesure', `${(await a.faire<string[]>('lister', { dossier: d.a })).filter((n) => n.normalize('NFC') === nfc).length} fichier(s) distinct(s)`, 'mesure');
    await a.faire('ecrire', { cible: join(d.a, 'Note.txt'), lettre: 'A', taille: 10 });
    await a.faire('ecrire', { cible: join(d.a, 'NOTE.TXT'), lettre: 'B', taille: 10 });
    const notes = (await a.faire<string[]>('lister', { dossier: d.a })).filter((n) => n.toLowerCase() === 'note.txt');
    noter('« Note.txt » puis « NOTE.TXT »', 'un seul fichier (Windows ne distingue pas)', notes.join(', '), notes.length === 1);
    for (const brut of ['CON.txt', 'fin.', 'espace ', 'a:b.txt', 'a?b.txt']) {
      const avant = readdirSync(d.serveur);
      const r = await a.demander('ecrire', { cible: `${d.a}${sep}${brut}`, lettre: 'A', taille: 10 });
      const liste = readdirSync(d.serveur);
      noter(`Nom interdit « ${brut} » sans nettoyage`, 'refusé', `${dire(r)} ; présent sous ce nom sur le serveur : ${liste.includes(brut)} ; nouveaux noms : ${liste.filter((n) => !avant.includes(n)).join(', ') || 'aucun'}`, 'mesure');
    }
  });

  it('chemins de plus de 260 signes', async () => {
    const d = dossierEssai('long');
    for (const [adresse, base] of [['adresse réseau', d.a], ['lecteur associé', d.relaye]] as const) {
      const sous = join(base, adresse === 'adresse réseau' ? 'r' : 'l', ...Array.from({ length: 6 }, (_, i) => `dossier-${i}-${'x'.repeat(48)}`));
      const cible = join(sous, 'note.txt');
      const ecrit = await a.demander('ecrire', { cible, lettre: 'A', taille: 100 });
      const lu = await a.demander('verifier', { chemin: cible, taille: 100 });
      const renomme = await a.demander('renommer', { de: sous, vers: `${sous}-bis` });
      noter(`Chemin de ${cible.length} signes (${adresse})`, 'écrit, relu, dossier renommé', `écrit : ${dire(ecrit)} ; relu : ${lu.ok && lu.valeur.entier === 'A'} ; renommé : ${dire(renomme)}`, ecrit.ok && lu.ok && renomme.ok);
    }
    const nom = await a.demander('ecrire', { cible: join(d.a, `${'n'.repeat(250)}.txt`), lettre: 'A', taille: 10 });
    noter('Nom d’un seul élément de 254 signes (l’écriture ajoute un suffixe de 15 signes)', 'refus clair', dire(nom), 'mesure');
    writeFileSync(join(d.serveur, 'source.txt'), 'A');
    for (const n of [200, 215]) {
      const copie = await a.demander('copier', { source: join(d.a, 'source.txt'), cible: join(d.a, `${'c'.repeat(n - 4)}.txt`) });
      noter(`Copier sous un nom de ${n} signes (la copie ajoute un suffixe de 52 signes)`, 'mesure', dire(copie), 'mesure');
    }
  });
});

describe('droits et place', () => {
  it('partage en lecture seule', async () => {
    const d = dossierEssai('lecture');
    writeFileSync(join(d.serveur, 'deja.txt'), 'A'.repeat(10));
    const dossier = join(LIEUX.lecture, d.serveur.slice(LIEUX.serveur.length + 1));
    const lu = await a.demander('verifier', { chemin: join(dossier, 'deja.txt'), taille: 10 });
    noter('Partage en lecture seule : lire', 'réussi', dire(lu), lu.ok);
    const sonde = await a.demander('sonder', { dossier });
    noter('Partage en lecture seule : contrôle « joignable »', 'dit que le droit d’écrire manque', String(sonde.valeur ?? 'joignable'), /droit d’écrire/.test(String(sonde.valeur)));
    const ecrit = await a.demander('ecrire', { cible: join(dossier, 'deja.txt'), lettre: 'B', taille: 10 });
    noter('Partage en lecture seule : remplacer', 'refusé, fichier intact', dire(ecrit), !ecrit.ok);
    expect(readFileSync(join(d.serveur, 'deja.txt'), 'utf8')).toBe('A'.repeat(10));
  });

  it('disque du serveur plein', async () => {
    const cible = join(LIEUX.petit, 'gros.bin');
    await a.faire('ecrire', { cible, lettre: 'A', taille: 2 * Mo });
    const plein = await a.demander('ecrire', { cible, lettre: 'B', taille: 120 * Mo });
    const reste = await a.faire<string[]>('lister', { dossier: LIEUX.petit });
    const garde = await a.faire('verifier', { chemin: cible, taille: 2 * Mo });
    expect(garde.entier).toBe('A');
    const inconnus = reste.filter((n) => n.includes('project-os'));
    noter('Disque du serveur plein : remplacer un fichier', 'refusé, ancien fichier intact, aucun reste', `${dire(plein)} ; restes : ${inconnus.join(', ') || 'aucun'}`, !plein.ok && inconnus.length === 0);
    const apres = await a.demander('ecrire', { cible, lettre: 'C', taille: Mo });
    noter('Disque plein : un petit fichier passe encore ensuite', 'réussi', dire(apres), apres.ok);
  });
});

describe('racine du partage', () => {
  it('écrire un fichier directement à la racine, sans sous-dossier', async () => {
    for (const [nom, racine] of [['adresse réseau', LIEUX.posteA], ['lecteur associé', LIEUX.relaye]] as const) {
      const r = await a.demander('ecrire', { cible: join(racine, `racine-${nom.length}.bin`), lettre: 'A', taille: 10 });
      noter(`Écrire un fichier à la racine même du partage (${nom})`, 'réussi', dire(r), r.ok);
    }
  });
});

describe('durée', () => {
  it('copie de 200 fichiers de 100 Ko', async () => {
    const local = dossierLocal();
    const noms = semer(join(local.chemin, 'source'), 200, 100_000);
    const copier = async (cible: string, nombre = noms.length) => (await a.demander('copierPlusieurs', { source: join(local.chemin, 'source'), sepSource: sep, cible, sepCible: sep, noms: noms.slice(0, nombre) })) as { ok: boolean; ms: number; message?: string };
    const d = dossierEssai('copie');
    const surDisque = await copier(join(local.chemin, 'cible'));
    const surPartage = await copier(join(d.a, 'direct'));
    noter('Copier 200 fichiers de 100 Ko', 'mesure', `disque du poste ${surDisque.ms} ms ; partage ${surPartage.ms} ms`, 'mesure');
    for (const [ms, nombre] of [[5, 200], [20, 50]] as const) {
      await relais(`retard?ms=${ms}`);
      const lent = await copier(join(d.relaye, `lent-${ms}`), nombre);
      await relais('retard?ms=0');
      noter(`Copier ${nombre} fichiers de 100 Ko, serveur à ${2 * ms} ms aller-retour`, 'mesure', `${lent.ok ? '' : `échec ${lent.message} ; `}${(lent.ms / 1000).toFixed(1)} s, soit ${Math.round(lent.ms / nombre)} ms par fichier`, 'mesure');
    }
    local.retirer();
    expect(readdirSync(join(d.serveur, 'direct'))).toHaveLength(200);
  });
});
