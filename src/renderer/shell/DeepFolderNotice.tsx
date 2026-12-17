/**
 * Avertissement non bloquant à l'ouverture d'un espace dont le dossier est profond sous Windows (audit du 16/12/2026, DATA-N14,
 * D-420) : au-delà de 90 signes, des pièces de documents pourraient ne pas s'ouvrir dans Word ou l'Explorateur. Phrase commune
 * avec l'accueil (`deepFolderWarning`). Masquable pour la session.
 */
import { useState } from 'react';
import { deepFolderWarning } from '../../core/domain/deep-folder';
import { platform } from '../api/client';
import { Button } from '../components/ui';

export function DeepFolderNotice({ directory }: { directory: string }) {
  const [hidden, setHidden] = useState(false);
  // Rendu hors fenêtre (essais d'écran rendus côté serveur) : pas de plateforme connue, pas d'avertissement.
  const warning = deepFolderWarning(directory, typeof window === 'undefined' ? 'unknown' : platform());
  if (hidden || warning === null) return null;
  return (
    <div className="banner banner-warning" role="note" data-deep-folder="true">
      {warning}{' '}
      <Button size="sm" variant="ghost" onClick={() => setHidden(true)}>
        Masquer
      </Button>
    </div>
  );
}
