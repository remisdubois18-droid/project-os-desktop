/**
 * D-346 : contrôles des réponses de la vérification complète, sur des formes que prend un vrai modèle (bloc ```json,
 * date en lettres ou en chiffres, titre d'action reformulé). Fonctions pures.
 */
import { describe, expect, it } from 'vitest';
import { checkMeetingActions, checkSourcedAnswer } from '../../src/backend/modules/providers/verification';

const ENTRIES = [
  { ref: 'A-1', itemId: 'verif-a1' },
  { ref: 'A-2', itemId: 'verif-a2' },
  { ref: 'D-1', itemId: 'verif-d1' },
];
const sourced = (answer: string) => checkSourcedAnswer('```json\n' + JSON.stringify({ answer, sources: ['A-2'] }) + '\n```', ENTRIES);
const exact = (answer: string) => sourced(answer).find((c) => c.label.endsWith('réponse exacte'))!.ok;

describe('vérification complète : contrôles des réponses', () => {
  it('accepte les écritures courantes de la date attendue', () => {
    for (const a of ['Le 2027-03-14 [A-2].', 'Le 14/03/2027.', 'Le 14.03.2027.', 'Le 14-03-27.', 'Le 14 mars 2027.', 'Le 14 Mars.', 'Prévue le 14 mars.', 'le 14 / 03']) expect(exact(a), a).toBe(true);
  });

  it('refuse une autre date', () => {
    for (const a of ['Le 2027-01-20.', 'Le 1er avril 2027.', 'Le 114/03/2027.', 'Le 24 mars 2027.']) expect(exact(a), a).toBe(false);
  });

  it('bloc ```json accepté comme format attendu', () => {
    expect(sourced('Le 14 mars 2027 [A-2].').every((c) => c.ok)).toBe(true);
  });

  it('compte rendu : action reformulée (« calendrier ») acceptée, décision seule refusée', () => {
    const reply = (nature: string, title: string) =>
      JSON.stringify({ points: [{ point: null, propositions: [{ nature, title, assignee: null, due: null, excerpt: null, a_confirmer: false }] }] });
    expect(checkMeetingActions(reply('action', 'Envoyer le calendrier révisé')).every((c) => c.ok)).toBe(true);
    expect(checkMeetingActions(reply('decision', 'Planning retenu'))[1]!.ok).toBe(false);
  });
});
