/**
 * Chantier PIL-DOC : le guide (chapitres 1 et 5) et l'en-tête de `BaselinesTab.tsx` décrivent ce que fait le produit aujourd'hui.
 * Une référence de simple constat reste permise sans demande de changement (essai `tests/integration/pil-reference-constat.test.ts`) ;
 * seules les suivantes peuvent s'appuyer sur une demande approuvée. Textes comparés après normalisation (sans `**`, sans préfixe
 * de puce ou de commentaire, blancs fusionnés, apostrophe droite).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const racine = join(__dirname, '..', '..');
const normalise = (t: string): string =>
  t
    .replace(/\*\*/g, '')
    .replace(/^\s*(\/\*\*|\*\/|\*|-)\s+/gm, '')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const lire = (chemin: string): string => normalise(readFileSync(join(racine, chemin), 'utf8'));

const FAUX = "les suivantes s'appuient sur une demande de changement approuvée";
const JUSTE = "une référence de simple constat est permise à tout moment";
const JUSTE_SUITE = "les suivantes peuvent s'appuyer sur une demande de changement approuvée";

describe('PIL-DOC : références de simple constat', () => {
  it.each(['docs/guide/05-phases-jalons.md', 'src/renderer/features/projects/BaselinesTab.tsx'])('%s : phrase fausse absente, phrase juste présente', (chemin) => {
    const texte = lire(chemin).toLowerCase();
    expect(texte).not.toContain(FAUX);
    expect(texte).not.toContain('la première est libre');
    expect(texte).toContain(JUSTE);
    expect(texte).toContain(JUSTE_SUITE);
  });

  it('chapitre 5 : exemple à prénoms, boutons absents avec une note, « voir tout le projet »', () => {
    const texte = lire('docs/guide/05-phases-jalons.md');
    expect(texte).toContain('Marc');
    expect(texte).toContain('Alpha');
    expect(texte).toContain("le bouton n'apparaît pas et une note le dit");
    expect(texte).toContain('demandent aussi de voir tous les éléments du projet');
  });

  it('chapitre 1 : « Ce qui me concerne » par défaut dans « Mon travail », comportement actuel', () => {
    const texte = lire('docs/guide/01-installer-demarrer.md');
    expect(texte).toContain('Ce qui me concerne');
    expect(texte).toContain('dont le champ « personne » porte votre nom');
    expect(texte).toContain('réunions dont vous êtes participant');
    expect(texte).toContain('Tous mes projets');
  });
});
