/**
 * Demande déposée par un autre écran (« ouvrir ce document », « ouvrir cette réunion »), lue au premier affichage. React peut recommencer
 * un premier affichage interrompu, sur un ordinateur occupé : prise pendant le rendu, la demande serait alors perdue. Elle se lit donc
 * sans être oubliée (`peek`), puis s'oublie une fois l'écran affiché (`take`).
 */
import { useEffect, useState } from 'react';

export function useAskedOnce<T>(peek: () => T | null, take: () => unknown): T | null {
  const [asked] = useState(peek);
  // Le geste du premier affichage, gardé tel quel : l'oubli se fait une seule fois, au montage.
  const [forget] = useState(() => take);
  useEffect(() => {
    if (asked !== null) forget();
  }, [asked, forget]);
  return asked;
}
