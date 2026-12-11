/**
 * Mandat D-288, suites-cr (D-310 Q6) : geste « Ajouter les participants » — adresses connues ajoutées aux destinataires saisis,
 * sans doublon ; participants sans adresse dits en mots ; aucune adresse exigée.
 */
import { describe, expect, it } from 'vitest';
import { addParticipantAddresses, participantsAddedMessage } from '../../src/core/meetings/participants-mail';

const P = [
  { name: 'Marie Martin', email: 'marie.martin@exemple.test' },
  { name: 'Directrice générale des services', email: null },
  { name: 'Paul Durand', email: 'Paul.Durand@exemple.test' },
  { name: 'Invité sans champ' },
];

describe('Ajouter les participants', () => {
  it('ajoute les adresses connues après celles déjà saisies, sans doublon (casse ignorée)', () => {
    const r = addParticipantAddresses('paul.durand@exemple.test; direction@exemple.test', P);
    expect(r).toEqual({
      text: 'paul.durand@exemple.test, direction@exemple.test, marie.martin@exemple.test',
      added: 1,
      already: 1,
      without: ['Directrice générale des services', 'Invité sans champ'],
    });
    expect(participantsAddedMessage(r, P.length)).toBe(
      '1 adresse ajoutée aux destinataires. 1 adresse figurait déjà parmi les destinataires. 2 participants n’ont pas d’adresse : Directrice générale des services, Invité sans champ.',
    );
  });

  it('champ vide ; un seul participant sans adresse ; aucun participant', () => {
    const r = addParticipantAddresses('', P.slice(0, 2));
    expect(r.text).toBe('marie.martin@exemple.test');
    expect(participantsAddedMessage(r, 2)).toBe('1 adresse ajoutée aux destinataires. 1 participant n’a pas d’adresse : Directrice générale des services.');
    const none = addParticipantAddresses('a@exemple.test', [{ name: 'X', email: null }]);
    expect(none.text).toBe('a@exemple.test');
    expect(participantsAddedMessage(none, 1)).toBe('Aucune adresse ajoutée. 1 participant n’a pas d’adresse : X.');
    expect(participantsAddedMessage(addParticipantAddresses('', []), 0)).toBe('Cette réunion n’a aucun participant.');
  });
});
