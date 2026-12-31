/** D-1245 : fiches qui décrivent une personne, et ce qu'elle a dit ; fonctions pures. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { nameMatcher } from '../../src/core/people/everything';
import { saidInMinutes, saidInTranscript } from '../../src/core/people/spoken';
import { describesPerson, personFieldsOf } from '../../src/core/people/subject';

const names = nameMatcher(['Quetzal Dupont', 'Q. Dupont']);
const latest = (key: string): MethodDefinition => METHOD_LIBRARY.filter((e) => e.definition.key === key).at(-1)!.definition;

describe('fiche qui décrit la personne', () => {
  it('la reconnaît par le réglage de la méthode, jamais par le nom du champ', () => {
    const event = latest('pret.evenement');
    expect(personFieldsOf(event, 'invite')).toEqual(['nom']);
    expect(personFieldsOf(event, 'temps_fort')).toBeNull();
    const training = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.modules?.training).at(-1)!;
    const reg = (training.modules!.training as { registrations: { typeKey: string; personField: string } }).registrations;
    expect(personFieldsOf(training, reg.typeKey)).toEqual([reg.personField]);
    expect(describesPerson(training, { typeKey: reg.typeKey, title: 'Inscription', fields: { [reg.personField]: 'Quetzal Dupont' } }, names)).toBe(true);
    expect(describesPerson(event, { typeKey: 'invite', title: 'Invité', fields: { nom: 'Alix Roc', organisation: 'Quetzal Dupont' } }, names)).toBe(false);
  });
  it('un titre qui est son nom suffit, un titre qui la cite non ; un bloc abîmé est ignoré', () => {
    const item = (title: string) => ({ typeKey: 'x', title, fields: {} });
    expect(describesPerson(null, item('DUPONT, Quetzal'), names)).toBe(true);
    expect(describesPerson(null, item('Appeler Quetzal Dupont'), names)).toBe(false);
    const broken = { ...latest('pret.evenement'), modules: { training: 3, stakeholders: { types: [null, 'a'] }, guests: [] } } as unknown as MethodDefinition;
    expect(personFieldsOf(broken, 'invite')).toBeNull();
  });
});

describe('texte qui désigne la personne', () => {
  const marie = nameMatcher(['Marie Martin', 'Martin']);
  it('son nom complet, seul ou à côté d’une civilité, d’une fonction ou d’une autre personne', () => {
    for (const text of ['Marie Martin', 'MARTIN Marie', 'martin, marie', 'Mme Marie Martin', 'M.Marie Martin', 'Marie Martin, direction', 'Marie Martin (accueil)', 'Marie Martin - accueil', 'Direction : Marie Martin', 'Alix Roc et Marie Martin', 'Alix Roc, Marie Martin', 'marie.martin@exemple.test', 'Marie Martin 0600000001', 'Marie Martin SARL', `Marie Martin, ${'a'.repeat(80)}`]) {
      expect(marie.designates(text), text).toBe(true);
    }
  });
  it('jamais un nom plus long que le sien, avec un trait d’union, un point ou un blanc', () => {
    for (const text of ['Anne-Marie Martin', 'Anne‑Marie Martin', 'Marie Martin-Lopez', 'Marie Martin–Lopez', 'Marie Martin Lopez', 'Anne Marie Martin', 'anne.marie.martin@exemple.test', 'Mme Anne-Marie Martin', 'Appeler Marie Martin', `${'a'.repeat(80)} Marie Martin`]) {
      expect(marie.test(text), text).toBe(true);
      expect(marie.designates(text), text).toBe(false);
    }
  });
  it('une écriture d’un seul mot, seulement si le texte n’est que ce mot', () => {
    expect(marie.designates('MARTIN')).toBe(true);
    for (const text of ['Paul Martin', 'Mme Martin', 'Martin, direction']) expect(marie.designates(text), text).toBe(false);
    expect(nameMatcher(['…']).designates('…')).toBe(false);
  });

  it('une phrase la nomme, sauf quand un autre mot de nom touche le sien (D-1524)', () => {
    const marie = nameMatcher(['Marie Martin', 'Mimi']);
    for (const text of [
      'Vu avec Marie Martin, à mi-temps.', 'Merci Marie Martin', 'Mme Marie Martin arrive', 'M.Marie Martin', 'À Marie Martin de voir', 'C’est l’avis de MARTIN Marie.', '- Marie Martin', 'Paul et Marie Martin (accueil)',
      'Marie Martin', 'marie martin', 'Marie Martin\nReprise le 12 mars', 'Présents : Paul\r\nMarie Martin', 'Vu avec Paul. Marie Martin revient', 'Absence Marie Martin', 'VU AVEC MARIE MARTIN', 'Marie Martin le 12 mars', 'vu avec marie martin',
    ])
      expect(marie.named(text), text).toBe(true);
    // Au doute, le passage seul est montré, et la ligne dit d'aller lire l'échange.
    for (const text of [
      'Vu avec Anne-Marie Martin', 'Anne Marie Martin arrive', 'A. Marie Martin', 'anne marie martin', 'Vu avec Marie Martin-Dupuis', 'Vu avec Marie Martin Dupuis', 'Marie Martin de La Tour', 'Marie Martin d’Aubigny', 'Marie Martin le Goff',
      'marie martin dupuis', 'écrire à anne.marie.martin@exemple.test', 'Vu avec Mimi', 'Vu avec Marie', '',
    ])
      expect(marie.named(text), text).toBe(false);
  });
});

describe('ce que la personne a dit', () => {
  it('dans une transcription : ses passages, avec leur instant', () => {
    const segments = [{ startMs: 65_000, text: ' Bonjour. ', speaker: 'Q. Dupont' }, { startMs: 0, text: 'Quetzal Dupont arrive', speaker: null }, null, { startMs: 3_700_000, text: 'Fin', speaker: 'Quetzal Dupont' }];
    expect(saidInTranscript(segments, names)).toBe('[1:05] Bonjour. [1:01:40] Fin');
    expect(saidInTranscript({ a: 1 }, names)).toBe('');
  });
  it('dans un compte rendu : de son nom jusqu’à l’intervenant suivant', () => {
    const text = 'Alix Roc : Bonjour.\n\nQuetzal Dupont : Je serai absent.\n\nTout le mois.\n\nAlix Roc : Noté.\n\nMerci.';
    expect(saidInMinutes(text, ['Alix Roc', 'Quetzal Dupont'], names)).toBe('Quetzal Dupont : Je serai absent.\n\nTout le mois.');
    expect(saidInMinutes('Quetzal Dupont : seul', [], names)).toBe('');
  });
});
