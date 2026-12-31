/** D-1407 : le numéro écrit dans le titre d'une réunion qui se répète, et les personnes entendues à noter présentes. */
import { describe, expect, it } from 'vitest';
import { numberedTitle, numberInTitle, titleWithNumber } from '../../src/core/meetings/series-title';
import { heardNotPresent } from '../../src/core/recordings/voices';

describe('numéro dans le titre', () => {
  it('un numéro annoncé avance, quelle que soit son écriture ; les zéros de tête sont gardés', () => {
    expect(numberedTitle('Réunion de chantier n°1', 1)).toBe('Réunion de chantier n°2');
    expect(numberedTitle('Réunion de chantier N° 9', 1)).toBe('Réunion de chantier N° 10');
    expect(numberedTitle('Comité nº3', 2)).toBe('Comité nº5');
    expect(numberedTitle('Atelier numéro 1 : besoins', 3)).toBe('Atelier numéro 4 : besoins');
    expect(numberedTitle('#07 Point d’équipe', 5)).toBe('#12 Point d’équipe');
    expect(numberedTitle('Point n°99', 1)).toBe('Point n°100');
  });

  it('plusieurs numéros : le dernier avance', () => {
    expect(numberedTitle('Lot n°3, réunion n°1', 1)).toBe('Lot n°3, réunion n°2');
  });

  it('un nombre seul, une année ou une référence ne changent jamais', () => {
    for (const title of ['Point d’équipe', 'Bilan 2027', 'Comité du 12', 'Marché n°2027-014', 'Dossier n°12/4', 'Salle n°4B', 'Balcon 1', 'Plan°2']) {
      expect(numberInTitle(title)).toBeNull();
      expect(numberedTitle(title, 1)).toBe(title);
    }
  });

  it('un titre reçoit un numéro choisi', () => {
    expect(titleWithNumber('Visite n°1', 4)).toBe('Visite n°4');
    expect(titleWithNumber('Visite', 4)).toBe('Visite');
  });
});

describe('personnes entendues, pas encore notées présentes', () => {
  const p = (name: string, attendance: string) => ({ name, attendance });
  it('mêmes accents et majuscules près ; une voix sans nom et une personne déjà présente ne donnent rien', () => {
    const people = [p('Élise Roux', 'unknown'), p('Bo Lambert', 'present'), p('Cam Petit', 'excused'), p('Dan Noël', 'absent')];
    expect(heardNotPresent([{ speaker: 'elise roux' }, { speaker: 'Bo Lambert' }, { speaker: 'Cam Petit' }, { speaker: 'Voix 4' }], people).map((x) => x.name)).toEqual(['Élise Roux', 'Cam Petit']);
    expect(heardNotPresent([], people)).toEqual([]);
  });
});
