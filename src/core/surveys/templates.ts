/**
 * Sondages — quatre modèles neutres de « Nouveau sondage » (chantier SONDAGES, D-258 ; étude § 1.6). Chacun produit un
 * questionnaire ordinaire, modifiable ensuite. Aucun ne vient d'une méthodologie : ni phase, ni livrable, ni rôle.
 */
import { generatedOptions, SURVEY_TEXT_ANSWER_MAX, type Questionnaire } from './model';

export interface SurveyTemplate {
  key: 'satisfaction' | 'retour_experience' | 'choix_date' | 'vote';
  label: string;
  description: string;
}

export const SURVEY_TEMPLATES: readonly SurveyTemplate[] = [
  { key: 'satisfaction', label: 'Satisfaction après une réunion', description: 'Une note, une question oui ou non et un commentaire libre.' },
  { key: 'retour_experience', label: 'Retour d’expérience', description: 'Ce qui a bien marché, ce qui serait à refaire autrement, une note d’ensemble.' },
  { key: 'choix_date', label: 'Choix d’une date', description: 'Des créneaux à cocher : chacun indique ceux qui lui conviennent.' },
  { key: 'vote', label: 'Vote', description: 'Une question et des options : chacun en choisit une.' },
];

const comment = (key: string, label: string) => ({ field: { key, label, type: 'longtext' as const, max: SURVEY_TEXT_ANSWER_MAX } });

/** Questionnaire de départ d'un modèle. Clé inconnue : le modèle « vote ». */
export function fromTemplate(key: string): Questionnaire {
  switch (key) {
    case 'satisfaction':
      return {
        title: 'Satisfaction après la réunion',
        intro: 'Quelques questions pour améliorer les prochaines réunions.',
        info: '',
        questions: [
          { field: { key: 'note', label: 'La réunion vous a-t-elle été utile ?', type: 'number', min: 1, max: 5, required: true, description: '1 : pas du tout ; 5 : tout à fait.' }, display: 'scale' },
          { field: { key: 'duree', label: 'La durée était-elle adaptée ?', type: 'boolean' } },
          comment('commentaire', 'Un commentaire ?'),
        ],
      };
    case 'retour_experience':
      return {
        title: 'Retour d’expérience',
        intro: 'Votre avis sur le déroulement du projet.',
        info: '',
        questions: [
          { field: { key: 'note', label: 'Votre appréciation d’ensemble', type: 'number', min: 1, max: 5, description: '1 : très insatisfaisant ; 5 : très satisfaisant.' }, display: 'scale' },
          comment('bien_marche', 'Qu’est-ce qui a bien marché ?'),
          comment('a_refaire', 'Que faudrait-il faire autrement ?'),
        ],
      };
    case 'choix_date':
      return {
        title: 'Choix d’une date',
        intro: 'Cochez tous les créneaux qui vous conviennent.',
        info: '',
        questions: [{ field: { key: 'creneaux', label: 'Créneaux possibles', type: 'multienum', options: generatedOptions(['Créneau 1', 'Créneau 2', 'Créneau 3']) } }],
      };
    default:
      return {
        title: 'Vote',
        intro: '',
        info: '',
        questions: [{ field: { key: 'choix', label: 'Votre choix', type: 'enum', required: true, options: generatedOptions(['Option A', 'Option B']) } }],
      };
  }
}
