/**
 * SM-24, Demande D7 de SM-22 — `removePoint` (milestone-editing.ts) : retirer un point lu ou visé par une règle de la méthode est
 * refusé (`pointRemovalRefusal`) ; retirer un point dit les documents et les réunions qui s'en détachent (`pointDetachments`).
 * Fonctions pures, aucun écran (l'écran : tests/unit-web/sm24-ecrans.test.ts).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { detachmentSentence, removePoint } from '../../src/core/studio/milestone-editing';
import { base, type Souple } from '../helpers/sm24-methodes';

const def = (d: Souple): MethodDefinition => d as MethodDefinition;
const withMeeting = (): Souple => {
  const d = base();
  d.expectedMeetings.push({ id: 'reu_revue', label: 'Réunion de revue', phase: 'etude', point: 'pt_revue', obligation: 'optional' });
  d.expectedMeetings.push({ id: 'reu_bis', label: 'Réunion de reprise', phase: 'etude', point: 'pt_revue', obligation: 'optional' });
  return d;
};

describe('SM-24 D7 — retrait d’un point', () => {
  it('un point visé par une règle de la méthode : refusé, la méthode n’est pas touchée', () => {
    const d = base();
    const r = removePoint(def(d), 'etude', 'pt_option'); // « Données personnelles » l'ajoute
    expect(r).toEqual({ refused: 'Ce point est cité par la règle de la méthode « Données personnelles » : modifiez-la d’abord.' });
    expect(d.phases[0].points).toHaveLength(2);
  });

  it('un point lu par la condition d’une règle : refusé aussi', () => {
    const d = base();
    d.conditionalRules.push({ id: 'r_lit', label: 'Lire la revue', when: { op: 'point', point: 'pt_revue', is: 'approved' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }] });
    expect(removePoint(def(d), 'etude', 'pt_revue')).toEqual({ refused: 'Ce point est cité par la règle de la méthode « Lire la revue » : modifiez-la d’abord.' });
  });

  it('un point non cité : retiré ; les documents et les réunions qui s’en détachent sont dits, séparément', () => {
    const r = removePoint(def(withMeeting()), 'etude', 'pt_revue');
    if ('refused' in r) throw new Error(r.refused);
    expect(r.documents).toEqual(['Dossier d’étude']);
    expect(r.meetings).toEqual(['Réunion de revue', 'Réunion de reprise']);
    expect(r.released).toEqual(['Dossier d’étude', 'Réunion de revue', 'Réunion de reprise']);
    expect((r.def.phases[0] as Souple).points.map((p: Souple) => p.id)).toEqual(['pt_option']);
    expect(validateMethodDefinition(r.def).issues).toEqual([]);
  });

  it('un point que rien ne demande : retiré sans rien à dire', () => {
    const d = base();
    d.deliverables = d.deliverables.filter((x: Souple) => x.id !== 'doc_etude');
    const r = removePoint(def(d), 'etude', 'pt_revue');
    if ('refused' in r) throw new Error(r.refused);
    expect([r.documents, r.meetings]).toEqual([[], []]);
    expect(detachmentSentence('Revue intermédiaire', r.documents, r.meetings, r.after)).toBeNull();
  });

  it('la phrase de retrait : un ou plusieurs documents, une ou plusieurs réunions, jamais « (s) »', () => {
    expect(detachmentSentence('Revue', ['Dossier'], [], 'checked')).toBe('Point « Revue » retiré. Il ne demande plus le document « Dossier ». Ce qui reste obligatoire sera contrôlé à la sortie de l’étape.');
    expect(detachmentSentence('Revue', ['A', 'B'], ['R'], 'checked')).toBe('Point « Revue » retiré. Il ne demande plus les documents « A », « B » et la réunion « R ». Ce qui reste obligatoire sera contrôlé à la sortie de l’étape.');
    expect(detachmentSentence('Revue', [], ['R', 'S'], 'checked')).toBe('Point « Revue » retiré. Il ne demande plus les réunions « R », « S ». Ce qui reste obligatoire sera contrôlé à la sortie de l’étape.');
    expect(detachmentSentence('Revue', ['A'], ['R'], 'checked')).not.toMatch(/\(s\)/);
  });
});
