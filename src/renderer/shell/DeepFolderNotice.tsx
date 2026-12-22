/**
 * Avertissement non bloquant à l'ouverture d'un espace dont le dossier est profond sous Windows (audit du 16/12/2026, DATA-N14,
 * D-420) : au-delà de 90 signes, des pièces de documents pourraient ne pas s'ouvrir dans Word ou l'Explorateur. Phrase commune
 * avec l'accueil (`deepFolderWarning`).
 *
 * D-455 (reste de l'audit de simplicité du 17/12/2026) : l'ancien bandeau, posé en tête de chaque écran, poussait tout le contenu
 * vers le bas (≈ 85 px). Il devient une petite pastille flottante en bas à gauche, hors du flux de la page : un clic déplie la
 * phrase complète ; « Ne plus afficher » retient le choix pour ce dossier sur ce poste (le réglage de l'accueil et de la
 * Sauvegarde continue de signaler le chemin long).
 */
import { useState } from 'react';
import { deepFolderWarning } from '../../core/domain/deep-folder';
import { platform } from '../api/client';
import { Button } from '../components/ui';
import { Sign } from '../components/icons';
import './deep-folder-notice.css';

const HIDDEN_KEY_PREFIX = 'pos.deep-folder-hidden:';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function hiddenFor(directory: string): boolean {
  return storage()?.getItem(HIDDEN_KEY_PREFIX + directory) === '1';
}

export function DeepFolderNotice({ directory }: { directory: string }) {
  const [hidden, setHidden] = useState(() => hiddenFor(directory));
  // Rendu hors fenêtre (essais d'écran rendus côté serveur) : pas de plateforme connue, pas d'avertissement.
  const warning = deepFolderWarning(directory, typeof window === 'undefined' ? 'unknown' : platform());
  if (hidden || warning === null) return null;
  const hide = () => {
    storage()?.setItem(HIDDEN_KEY_PREFIX + directory, '1');
    setHidden(true);
  };
  return (
    <details className="deep-folder-chip" data-deep-folder="true">
      <summary>
        <Sign kind="warning" /> Chemin du dossier long
      </summary>
      <div className="deep-folder-chip-body" role="note">
        <p>{warning}</p>
        <Button size="sm" variant="ghost" onClick={hide}>
          Ne plus afficher
        </Button>
      </div>
    </details>
  );
}
