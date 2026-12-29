/** Aperçu de la page à remplir, dans une fenêtre à part (D-971). La présentation est celle choisie dans les réglages, comme à l'envoi. */
import type { Questionnaire } from '../../../core/surveys';
import { call } from '../../api/client';
import { useLook } from '../../shell/looks';

export function usePagePreview(): (questionnaire: Questionnaire) => Promise<void> {
  const look = useLook('form');
  return async (questionnaire) => {
    await call('shell.previewForm', { questionnaire, look });
  };
}
