/**
 * Ouverture d'une pièce par le logiciel du poste depuis un écran qui n'a pas de bouton « Afficher dans le dossier » (lot G3
 * de l'audit du 17/12 : SEC-R01, SEC-N17) : pièce d'une carte, pièce jointe d'une réunion ou de sa copie invitée, fichier
 * des diapositives, version de modèle.
 *
 * - Type hors de la liste autorisée (SEC-N18, D-377) : le fichier est montré dans son dossier, jamais confié au système ;
 *   pièce reçue : marque « venu d'Internet » posée **avant** (FIC-01, audit du 18/12/2026) : un double-clic dans l'Explorateur
 *   garde le contrôle de Windows (le processus principal la pose aussi, `shell.showItemInFolder`).
 * - Pièce reçue (`received`, par défaut) : marque « venu d'Internet » posée (Windows) et avis avant l'ouverture si le fichier
 *   porte des macros ou des liaisons, comme pour un document (`documents.prepareFileOpen`).
 */
import { canOpenDirectly } from '../../core/documents/program-files';
import { call } from '../api/client';
import { askConfirm } from './confirm-dialog';
import { activeContentWarning, NOT_OPENABLE_SHOWN } from '../features/documents/open-warning';

export type ReceivedOpenOutcome = 'shown' | 'opened' | 'cancelled';

export async function openReceivedFile(path: string, opts: { received?: boolean } = {}): Promise<ReceivedOpenOutcome> {
  if (!canOpenDirectly(path)) {
    if (opts.received !== false) await call('documents.prepareFileOpen', { path });
    await call('shell.showItemInFolder', { path });
    return 'shown';
  }
  if (opts.received !== false) {
    const prep = await call('documents.prepareFileOpen', { path });
    if (prep.activeContent.length > 0 && !(await askConfirm(activeContentWarning(prep.activeContent, prep.protectedView)))) return 'cancelled';
  }
  await call('shell.openPath', { path });
  return 'opened';
}

/** Message à annoncer après l'ouverture : seul le fichier montré dans son dossier est annoncé. */
export const receivedOpenNotice = (outcome: ReceivedOpenOutcome | undefined): string => (outcome === 'shown' ? NOT_OPENABLE_SHOWN : '');
