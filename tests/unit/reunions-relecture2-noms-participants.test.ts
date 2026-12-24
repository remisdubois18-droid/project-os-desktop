/** Relecture des réunions, reuniv-4 et reunions-13 : nom d'inscription d'un participant, personnes manquantes, noms relus dans la fiche. */
import { describe, expect, it } from 'vitest';
import { notedNames } from '../../src/core/meetings/noted-participants';
import { missingParticipants, participantName } from '../../src/core/meetings/participant-names';

const list = {
  people: [
    { name: 'Jeanne Martin', aliases: ['J. Martin', 'Mme Martin'] },
    { name: 'Élodie Roux', aliases: [] },
  ],
};

describe('participantName', () => {
  it('une autre écriture de la fiche, ou une écriture qui ne change que la casse ou les accents, prend le nom de la fiche', () => {
    for (const typed of ['Jeanne Martin', ' J. Martin ', 'Mme Martin', 'jeanne martin']) expect(participantName(list, typed), typed).toBe('Jeanne Martin');
    expect(participantName(list, 'Elodie ROUX')).toBe('Élodie Roux');
  });

  it('un invité extérieur garde le nom tapé ; une simple initiale n’est jamais devinée', () => {
    expect(participantName(list, '  Paul Durand ')).toBe('Paul Durand');
    expect(participantName(list, 'É. Roux')).toBe('É. Roux');
    expect(participantName({ people: [] }, 'jeanne martin')).toBe('jeanne martin');
  });

  it('deux fiches aussi proches, ou deux personnes dites différentes : le nom tapé reste', () => {
    expect(participantName({ people: [{ name: 'Rene Petit' }, { name: 'RENÉ PETIT' }] }, 'René Petit')).toBe('René Petit');
    expect(participantName({ ...list, distinct: [['Élodie Roux', 'Elodie Roux']] }, 'Elodie Roux')).toBe('Elodie Roux');
  });
});

it('missingParticipants : une personne une seule fois, quelle que soit son écriture', () => {
  const wanted = [{ name: 'Mme Martin' }, { name: 'Paul Durand' }, { name: 'paul durand' }, { name: ' ' }, { name: 'Elodie Roux' }];
  expect(missingParticipants(list, wanted, [{ name: 'J. Martin' }])).toEqual([{ name: 'Paul Durand' }, { name: 'Elodie Roux' }]);
});

describe('notedNames', () => {
  const type = { fields: [{ key: 'participants', label: 'Participants', type: 'longtext' }] } as never;
  const read = (text: string, participants: unknown[] = []) => notedNames(type, { participants: text }, participants);

  it('sépare sur la virgule, le point-virgule et le retour à la ligne, et sur rien d’autre', () => {
    expect(read('Jeanne Martin, Paul Durand ; Élodie Roux\n- Marie-Claude Petit\n• Luc et Anne Blanc')).toEqual([
      'Jeanne Martin',
      'Paul Durand',
      'Élodie Roux',
      'Marie-Claude Petit',
      'Luc et Anne Blanc',
    ]);
    expect(read('Jeanne Martin (réseau, téléphonie), Paul Durand / Élodie Roux')).toEqual(['Jeanne Martin (réseau, téléphonie)', 'Paul Durand / Élodie Roux']);
  });

  it('rien de vide, rien sans lettre ; liste déjà commencée : rien', () => {
    expect(read(' , ;\n - \n…, Jeanne Martin,')).toEqual(['Jeanne Martin']);
    expect(read('')).toEqual([]);
    expect(read('Jeanne Martin', [{}])).toEqual([]);
  });
});
