/**
 * Exemples de types de réunion GÉNÉRIQUES, proposés comme point de départ modifiable d'un bloc
 * `modules.meetings` (Studio, méthode de l'utilisateur). Ils ne sont appliqués à aucune méthode
 * fournie et ne portent aucune règle métier propre à une organisation (aucune règle Exempleville) :
 * seulement des intitulés de sections et d'ordre du jour, tous renommables ou supprimables.
 */
import type { MeetingsConfig } from '../contracts/api/meetings';

export const EXAMPLE_MEETINGS_CONFIG: MeetingsConfig = {
  meetingTypes: [
    {
      key: 'pilotage',
      label: 'Réunion de pilotage',
      description: 'Exemple : suivre l’avancement, arbitrer et décider. À adapter librement.',
      agenda: ['Avancement depuis la dernière réunion', 'Décisions à prendre', 'Points d’attention', 'Prochaines étapes'],
      sections: [
        { key: 'participants', kind: 'participants', title: 'Participants' },
        { key: 'ordre_du_jour', kind: 'agenda', title: 'Ordre du jour' },
        { key: 'points', kind: 'facts', title: 'Points examinés' },
        { key: 'valide', kind: 'validated', title: 'Décisions et actions validées' },
        { key: 'a_instruire', kind: 'pending', title: 'Propositions restant à examiner' },
        { key: 'ecarte', kind: 'rejected', title: 'Propositions écartées' },
        { key: 'a_confirmer', kind: 'uncertain', title: 'Points à confirmer' },
      ],
    },
    {
      key: 'point_equipe',
      label: 'Point d’équipe',
      description: 'Exemple : réunion courte et régulière de l’équipe projet. À adapter librement.',
      agenda: ['Tour de table', 'Actions en cours', 'Difficultés rencontrées'],
      sections: [
        { key: 'participants', kind: 'participants', title: 'Participants' },
        { key: 'echanges', kind: 'facts', title: 'Échanges' },
        { key: 'actions', kind: 'validated', title: 'Actions validées' },
        { key: 'en_attente', kind: 'pending', title: 'Propositions en attente' },
        { key: 'a_clarifier', kind: 'uncertain', title: 'Points à clarifier' },
      ],
    },
    {
      key: 'atelier',
      label: 'Atelier',
      description: 'Exemple : séance de travail collectif (recueil, conception, arbitrage préparatoire). À adapter librement.',
      agenda: ['Objectifs de l’atelier', 'Travaux', 'Synthèse et suites'],
      sections: [
        { key: 'participants', kind: 'participants', title: 'Participants' },
        { key: 'programme', kind: 'agenda', title: 'Programme' },
        { key: 'contributions', kind: 'facts', title: 'Contributions et constats' },
        { key: 'propositions', kind: 'pending', title: 'Propositions issues de l’atelier' },
        { key: 'valide', kind: 'validated', title: 'Éléments validés' },
        { key: 'questions', kind: 'uncertain', title: 'Questions ouvertes' },
        { key: 'suites', kind: 'free', title: 'Suites à donner' },
      ],
    },
  ],
};

/** Copie indépendante, pour qu'un appelant puisse la modifier sans altérer l'exemple. */
export function exampleMeetingsConfig(): MeetingsConfig {
  return structuredClone(EXAMPLE_MEETINGS_CONFIG);
}
