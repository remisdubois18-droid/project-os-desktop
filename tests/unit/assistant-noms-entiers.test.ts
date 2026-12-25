/** Noms reconnus entiers seulement (participants et intervenants des réunions) : fonctions pures du remplacement. */
import { describe, expect, it } from 'vitest';
import { maskText, unmaskText, type KnownData } from '../../src/core/providers/anonymize';

const known = (wholeNames: string[], people: string[][] = []): KnownData => ({ people, amounts: [], wholeNames });
const masked = (text: string, k: KnownData) => maskText(text, k).text;

describe('noms reconnus entiers seulement', () => {
  it('le nom entier est remplacé quels que soient la casse, les accents et l’ordre des mots', () => {
    const k = known(['Marc Lefebvre']);
    expect(masked('Marc Lefebvre, marc lefebvre, LEFEBVRE Marc et Lefebvre, Marc.', k)).toBe('Personne 1, Personne 1, Personne 1 et Personne 1.');
  });

  it('un de ses mots, seul, reste', () => {
    const k = known(['Équipe technique', 'Marc Lefebvre']);
    expect(masked('L’étude technique de l’équipe ; Lefebvre valide.', k)).toBe('L’étude technique de l’équipe ; Lefebvre valide.');
    expect(masked('L’équipe technique valide.', k)).toBe('L’Personne 1 valide.');
  });

  it('un nom d’un seul mot n’est reconnu qu’écrit avec une majuscule', () => {
    const k = known(['Direction', 'Nadège']);
    expect(masked('Changer de direction ; la Direction et Nadège valident.', k)).toBe('Changer de direction ; la Personne 1 et Personne 2 valident.');
  });

  it('le même nom qu’une personne connue garde son étiquette et sa retraduction', () => {
    const m = maskText('Marc Lefebvre puis M. Lefebvre-Marc et Lefebvre.', known(['MARC LEFEBVRE'], [['Marc Lefebvre', 'M. Lefebvre']]));
    expect(m.text.startsWith('Personne 1 puis ')).toBe(true);
    expect(m.text).not.toContain('Lefebvre');
    expect(unmaskText('Personne 1', m).text).toBe('Marc Lefebvre');
  });

  it('sans nom à reconnaître entier, rien ne change', () => {
    const people = [['Jean Martin']];
    const text = 'Jean Martin et l’équipe technique, 12 500 €.';
    expect(maskText(text, { people, amounts: [] }).text).toBe(maskText(text, known([], people)).text);
  });
});
