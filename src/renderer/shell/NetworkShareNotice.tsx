/**
 * Avertissement non bloquant pour un espace rangé dans un dossier réseau (écart EC-24, réponse A-6) : une seule
 * personne à la fois ; le travail à plusieurs sur un même espace n'est pas pris en charge. Masquable pour la session.
 */
import { useState } from 'react';
import { Button } from '../components/ui';

export function NetworkShareNotice() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div className="banner banner-warning network-share" role="note" data-network-share="true">
      <strong>Espace de travail rangé dans un dossier réseau.</strong> Il s’utilise par une seule personne à la fois : le travail à plusieurs sur un même
      Espace de travail n’est pas pris en charge. Fermez l’Espace de travail avant de l’ouvrir sur un autre poste, et sauvegardez régulièrement.{' '}
      <Button size="sm" variant="ghost" onClick={() => setHidden(true)}>
        Masquer
      </Button>
    </div>
  );
}
