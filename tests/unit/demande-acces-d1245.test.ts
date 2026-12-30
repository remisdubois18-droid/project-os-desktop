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
