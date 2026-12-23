/**
 * Ouverture d'une pièce par le logiciel du poste depuis un écran qui n'a pas de bouton « Afficher dans le dossier » (lot G3
 * de l'audit du 17/12 : SEC-R01, SEC-N17) : pièce d'une carte, pièce jointe d'une réunion ou de sa copie invitée, fichier
 * des diapositives, version de modèle.
 *
 * - Type hors de la liste autorisée (SEC-N18, D-377) : le fichier est montré dans son dossier, jamais confié au système ; une
 *   pièce reçue reçoit d'abord la marque « venu d'Internet » (ATQ-03).
 * - Pièce reçue (`received`, par défaut) : marque « venu d'Internet » posée (Windows) et avis avant l'ouverture si le fichier
 *   porte des macros ou des liaisons, comme pour un document (`documents.prepareFileOpen`). Un modèle est préparé sans marque ni avis.
 * - Le fichier confié au système est celui que rend la préparation : un contenu gardé chiffré y est copié en clair (D-500).
 */
import { canOpenDirectly } from '../../core/documents/program-files';
import { call } from '../api/client';
import { askConfirm } from './confirm-dialog';
import { activeContentWarning, NOT_OPENABLE_SHOWN } from '../features/documents/open-warning';

export type ReceivedOpenOutcome = 'shown' | 'opened' | 'cancelled';

export async function openReceivedFile(path: string, opts: { received?: boolean } = {}): Promise<ReceivedOpenOutcome> {
  const params = { path, ...(opts.received === false ? { received: false } : {}) };
  if (!canOpenDirectly(path)) {
    // ATQ-03 : la marque « venu d'Internet » est posée AVANT de montrer le fichier (Windows) : un double-clic dans l'explorateur
    // garde les protections du système (SmartScreen, contenu bloqué d'une aide .chm, mode protégé…).
    const shown = await call('documents.prepareFileOpen', params);
    await call('shell.showItemInFolder', { path: shown.path });
    return 'shown';
  }
  const prep = await call('documents.prepareFileOpen', params);
  if (prep.activeContent.length > 0 && !(await askConfirm(activeContentWarning(prep.activeContent, prep.protectedView)))) return 'cancelled';
  await call('shell.openPath', { path: prep.path });
  return 'opened';
}

/** Message à annoncer après l'ouverture : seul le fichier montré dans son dossier est annoncé. */
export const receivedOpenNotice = (outcome: ReceivedOpenOutcome | undefined): string => (outcome === 'shown' ? NOT_OPENABLE_SHOWN : '');

/**
 * Pièce modifiée dans le dossier de son projet (D-485) : la retirer n'efface pas ce fichier, qui porte le travail de quelqu'un. Dans
 * l'Espace de travail, le nom d'une pièce commence par son identifiant ; dans un dossier de projet, il est lisible.
 */
export function keptInFolder(file: { id: string; absolutePath: string | null }, state: string): string {
  return state === 'modified' && file.absolutePath !== null && !file.absolutePath.includes(file.id) ? ' Ce fichier a été modifié : il reste dans le dossier du projet.' : '';
}
