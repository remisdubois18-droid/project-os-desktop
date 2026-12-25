/** Relecture de la version 2, G-documents-15 : le refus d'un second visa nomme le bouton tel qu'il est écrit dans l'encart « Visas ». */
import { describe, expect, it } from 'vitest';
import { guardGive, guardInscribe, type ReviewCheck } from '../../src/core/doc-reviews';
import { memberNameKey } from '../../src/core/team/names';
import { visaFormTitle } from '../../src/renderer/features/docreviews/visa-model';

const circuit = { state: 'open', createdByActorId: 'moi' } as const;
const given = { name: 'Paul Durand', verdict: 'favorable', givenByActorId: 'moi' } as const;
const message = (check: ReviewCheck<null>): string => (check.ok ? '' : check.message);

describe('G-documents-15 — changer un visa déjà inscrit', () => {
  it('visa reçu d’une autre personne', () => {
    const text = message(guardInscribe(circuit, given, 'moi'));
    expect(text).toContain(`« ${visaFormTitle('change', 'Paul Durand')} »`);
    expect(text).not.toContain('Changer ce visa');
  });
  it('son propre visa, dans un projet partagé', () => {
    const team = { name: 'Paul Durand', own: new Set([memberNameKey('Paul Durand')]), owner: false, others: new Set<string>() };
    expect(message(guardGive(circuit, given, null, team))).toContain(`« ${visaFormTitle('changeOwn', 'Paul Durand')} »`);
    expect(message(guardInscribe(circuit, given, 'moi', null, team))).toContain('« Changer mon visa »');
  });
});
