/**
 * Textes de l'ouverture d'un document par le logiciel du poste (audit du 16/12/2026, SEC-N17 et SEC-N18, D-377).
 * Fonctions pures, essayées sans écran.
 */
import type { ConfirmRequest } from '../../components/confirm-dialog';

export { NOT_OPENABLE_SHOWN } from '../../../core/documents/program-files';

/** Nombre de remarques citées dans l'avis ; les autres sont comptées. */
const SHOWN = 5;

/**
 * Avis avant d'ouvrir un document qui contient des macros, des liaisons ou des ressources chargées à l'ouverture (SEC-N17).
 * `protectedView` : la marque « venu d'Internet » a été posée (Windows), Office ouvrira le fichier en mode protégé.
 */
export function activeContentWarning(activeContent: readonly string[], protectedView: boolean): ConfirmRequest {
  const listed = activeContent.slice(0, SHOWN).map((a) => `• ${a}`);
  const more = activeContent.length - SHOWN;
  if (more > 0) listed.push(`• et ${more} autre${more > 1 ? 's' : ''} élément${more > 1 ? 's' : ''}`);
  const advice = protectedView
    ? 'Le fichier vient de l’extérieur : il s’ouvrira en mode protégé. N’activez le contenu (macros, modification, mise à jour des liens) que si vous connaissez sa source et lui faites confiance.'
    : 'N’activez les macros ni la mise à jour des liens que si vous connaissez la source de ce fichier et lui faites confiance.';
  return {
    title: 'Ouvrir un document qui contient du contenu actif ?',
    message: `Ce document contient des éléments que le logiciel qui l’ouvre peut exécuter ou aller chercher hors du poste. Project OS ne les exécute jamais.\n\n${listed.join('\n')}\n\n${advice}`,
    confirmLabel: 'Ouvrir quand même',
    cancelLabel: 'Ne pas ouvrir',
  };
}
