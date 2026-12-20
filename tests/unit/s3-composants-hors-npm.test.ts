/**
 * Audit du 18/12/2026, chantier S3 (FAB-06, FIC-02) — composants livrés hors npm : liste datée contrôlée contre le code
 * (`scripts/composants-hors-npm.mjs`, appelé par `scripts/check-audit.mjs`) et comparaison aux versions publiées.
 * Aucun accès au réseau : la lecture en ligne est remplacée par des réponses fabriquées.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  comparer,
  composants,
  ecartsListe,
  MAX_JOURS_REVUE,
  revueEnLigne,
  situation,
  versionsAdoptium,
  versionsLibreOffice,
  versionsMaven,
} from '../../scripts/composants-hors-npm.mjs';
import { LIBREOFFICE } from '../../scripts/prepare-libreoffice.mjs';

const suivis = composants();
const LISTE_REELLE = readFileSync(resolve('docs/exploitation/COMPOSANTS_HORS_NPM.md'), 'utf8');
const ENTETE = '| Composant | Version livrée | Revu le | À revoir le |\n| --- | --- | --- | --- |\n';
const liste = (lignes: string[]) => ENTETE + lignes.join('\n') + '\n';
const toutes = (revu: string, revoir: string) => suivis.map((c) => `| \`${c.id}\` | ${c.version} | ${revu} | ${revoir} |`);
const JOUR = '2026-12-20';

describe('composants suivis : versions lues dans le code', () => {
  it('LibreOffice, Java, lecteur MPP et ses bibliothèques, Jackcess, SheetJS, lecteur OneNote', () => {
    const ids = suivis.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['libreoffice', 'temurin', 'mpxj', 'poi', 'jackcess', 'sheetjs', 'onenote_parser']));
    expect(new Set(ids).size).toBe(ids.length);
    expect(suivis.find((c) => c.id === 'libreoffice')?.version).toBe(LIBREOFFICE.version);
    expect(readFileSync(resolve('scripts/prepare-java.mjs'), 'utf8')).toContain(`JAVA_RUNTIME_VERSION = '${suivis.find((c) => c.id === 'temurin')?.version}'`);
    // Même version de Jackcess que celle chargée par le lecteur Access.
    const jackcess = suivis.find((c) => c.id === 'jackcess')!.version;
    expect(readFileSync(resolve('src/backend/modules/imports/access.ts'), 'utf8')).toContain(`jackcess-${jackcess}.jar`);
    // Bibliothèques du lecteur MPP : celles dont le lecteur contrôle l'empreinte.
    const mpp = readFileSync(resolve('src/backend/modules/imports/mpp.ts'), 'utf8');
    for (const id of ['mpxj', 'poi', 'commons-io', 'log4j-api']) expect(mpp).toContain(`'${id}-${suivis.find((c) => c.id === id)!.version}.jar'`);
  });

  it('liste du dépôt : chaque composant, à la version livrée, dates lisibles et revue au plus mensuelle', () => {
    // Jour pris à la dernière revue inscrite : l'essai ne dépend pas de la date (l'échéance est l'affaire de check-audit).
    const revus = [...LISTE_REELLE.matchAll(/\| (\d{4}-\d{2}-\d{2}) \| \d{4}-\d{2}-\d{2} \|$/gm)].map((m) => m[1]).sort();
    expect(revus.length).toBe(suivis.length);
    expect(ecartsListe(LISTE_REELLE, { jour: revus.at(-1) })).toEqual([]);
  });
});

describe('contrôle de la liste (local, sans réseau)', () => {
  it('liste conforme : aucun écart', () => {
    expect(ecartsListe(liste(toutes(JOUR, '2027-01-15')), { jour: JOUR })).toEqual([]);
  });
  it('montée sans mise à jour de la liste : refus', () => {
    const lignes = toutes(JOUR, '2027-01-15').map((l) => (l.startsWith('| `mpxj`') ? l.replace(/\| [\d.]+ \|/, '| 16.10.0 |') : l));
    expect(ecartsListe(liste(lignes), { jour: JOUR })).toEqual([expect.stringMatching(/^mpxj : version 16\.10\.0 dans la liste, 16\.11\.0 livrée/)]);
  });
  it('composant livré absent, ligne inconnue, ligne en double : refus', () => {
    const lignes = toutes(JOUR, '2027-01-15').filter((l) => !l.startsWith('| `jackcess`'));
    lignes.push('| `zlib` | 1.3 | 2026-12-20 | 2027-01-15 |', lignes[0]!);
    const e = ecartsListe(liste(lignes), { jour: JOUR });
    expect(e).toEqual(expect.arrayContaining([
      expect.stringMatching(/^jackcess 5\.0\.3 : livré mais absent/),
      expect.stringMatching(/^zlib : composant inconnu du code/),
      'libreoffice : ligne en double.',
    ]));
  });
  it('seul le tableau sous l’en-tête est lu ; fins de ligne Windows acceptées', () => {
    const texte = liste(toutes(JOUR, '2027-01-15')) + '\nAutre tableau :\n\n| Outil | Version |\n| --- | --- |\n| zlib | 1.3 |\n';
    expect(ecartsListe(texte, { jour: JOUR })).toEqual([]);
    expect(ecartsListe(texte.replace(/\n/g, '\r\n'), { jour: JOUR })).toEqual([]);
  });
  it('« Revu le » du lendemain toléré (CI en heure UTC), pas au-delà', () => {
    expect(ecartsListe(liste(toutes('2026-12-21', '2027-01-15')), { jour: JOUR })).toEqual([]);
    expect(ecartsListe(liste(toutes('2026-12-22', '2027-01-15')), { jour: JOUR })[0]).toMatch(/« Revu le » dans le futur/);
  });
  it('dates : dépassée, illisible, revue dans le futur, échéance à plus de 31 jours', () => {
    expect(ecartsListe(liste(toutes('2026-11-01', '2026-12-01')), { jour: JOUR })[0]).toMatch(/date de revue dépassée \(2026-12-01\) : lancer « node scripts\/composants-hors-npm\.mjs --en-ligne »/);
    expect(ecartsListe(liste(toutes(JOUR, '2027-02-30')), { jour: JOUR })[0]).toMatch(/« À revoir le » absente ou illisible/);
    expect(ecartsListe(liste(toutes('', '2027-01-15')), { jour: JOUR })[0]).toMatch(/« Revu le » absente ou illisible/);
    expect(ecartsListe(liste(toutes(JOUR, '2027-01-21')), { jour: JOUR })[0]).toMatch(new RegExp(`à plus de ${MAX_JOURS_REVUE} jours`));
    // Échéance du jour même : encore acceptée.
    expect(ecartsListe(liste(toutes('2026-11-19', JOUR)), { jour: JOUR })).toEqual([]);
  });
  it('tableau absent : refus explicite', () => {
    expect(ecartsListe('# rien', { jour: JOUR })[0]).toMatch(/tableau des composants introuvable/);
  });
});

describe('comparaison aux versions publiées (réponses fabriquées)', () => {
  it('lecture des sources : Maven (versions stables seulement), LibreOffice, Adoptium', () => {
    expect(versionsMaven('<versions><version>5.5.1</version><version>6.0.0-beta1</version><version>3.0-FINAL</version><version>6.0.1</version></versions>')).toEqual(['5.5.1', '6.0.1']);
    expect(versionsLibreOffice('<a href="26.2.7/">26.2.7/</a> <a href="26.8.4/">26.8.4/</a> <a href="../">..</a>').sort()).toEqual(['26.2.7', '26.8.4']);
    expect(versionsAdoptium({ versions: [{ major: 21, minor: 0, security: 14, build: 7 }] })).toEqual(['21.0.14+7']);
  });
  it('versions comparées comme des nombres, pas comme du texte', () => {
    expect(comparer('16.12.2', '16.9.0')).toBeGreaterThan(0);
    expect(comparer('21.0.13+9', '21.0.13+10')).toBeLessThan(0);
    expect(comparer('26.8.3', '26.8.3')).toBe(0);
  });
  it('retard dans la même série ; nouvelle série seulement signalée', () => {
    const poi = { id: 'poi', version: '5.5.1', source: { type: 'maven' } };
    expect(situation(poi, ['5.5.0', '5.5.1', '6.0.1'])).toEqual({ etat: 'a-jour', memeSerie: '5.5.1', nouvelleSerie: '6.0.1' });
    expect(situation(poi, ['5.5.2']).etat).toBe('retard');
    const lo = { id: 'libreoffice', version: '26.8.3.1', source: { type: 'libreoffice' } };
    expect(situation(lo, ['26.8.3', '27.2.0'])).toEqual({ etat: 'a-jour', memeSerie: '26.8.3', nouvelleSerie: '27.2.0' });
    expect(situation(lo, ['26.8.4']).etat).toBe('retard');
    // Série livrée retirée des versions publiées : jamais « à jour » (relecture du chantier S3).
    expect(situation(lo, ['27.2.1', '27.8.0'])).toEqual({ etat: 'serie-absente', memeSerie: null, nouvelleSerie: '27.8.0' });
    expect(situation(lo, []).etat).toBe('inconnu');
  });
  it('rapport : retard → sortie 1 ; source illisible → 2 sans rien affirmer ; SheetJS revu à la main', async () => {
    const pages: Record<string, string> = {
      'https://repo1.maven.org/maven2/net/sf/mpxj/mpxj/maven-metadata.xml': '<version>16.11.0</version><version>16.12.2</version>',
      'https://crates.io/api/v1/crates/onenote_parser/versions': JSON.stringify({ versions: [{ num: '2.0.0', yanked: false }, { num: '2.0.1', yanked: true }, { num: '3.0.0-rc.1', yanked: false }] }),
    };
    const lireTexte = async (url: string) => {
      if (!(url in pages)) throw new Error('HTTP 503');
      return pages[url]!;
    };
    const choisis = suivis.filter((c) => ['mpxj', 'onenote_parser', 'sheetjs'].includes(c.id));
    const r = await revueEnLigne({ suivis: choisis, lireTexte });
    expect(r.code).toBe(1);
    expect(r.lignes).toEqual([
      'mpxj 16.11.0 : version plus récente dans la même série : 16.12.2.',
      'sheetjs 0.20.3 : aucune source lisible automatiquement, à revoir à la main (voir la liste).',
      'onenote_parser 2.0.0 : dernière de sa série.',
    ]);
    const r2 = await revueEnLigne({ suivis: suivis.filter((c) => c.id === 'libreoffice'), lireTexte });
    expect(r2).toEqual({ code: 2, lignes: ['libreoffice 26.8.3.1 : non vérifié (HTTP 503).'] });
    // Source illisible lue d'abord, retard ensuite : le retard l'emporte (1), quel que soit l'ordre.
    const r3 = await revueEnLigne({ suivis: suivis.filter((c) => ['libreoffice', 'mpxj'].includes(c.id)), lireTexte });
    expect(r3.code).toBe(1);
    // Série livrée plus publiée : sortie 1.
    const r4 = await revueEnLigne({ suivis: suivis.filter((c) => c.id === 'libreoffice'), lireTexte: async () => '<a href="27.2.1/">' });
    expect(r4).toEqual({ code: 1, lignes: ['libreoffice 26.8.3.1 : sa série n’est plus publiée (sans doute plus corrigée) ; série plus récente : 27.2.1.'] });
  });
});
