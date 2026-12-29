/** Fiches que la page peut citer par « @ » (D-1080), et le geste qui en ouvre une. L'écran du document les donne ; un modèle n'en a pas. */
import { createContext, useContext } from 'react';
import type { CiteChoice } from '../../../../core/documents/citations';

export interface PageCites {
  choices: readonly CiteChoice[];
  open(itemId: string): void;
}
const Cites = createContext<PageCites | null>(null);
export const PageCitesProvider = Cites.Provider;
export const usePageCites = (): PageCites | null => useContext(Cites);

/** Fiche citée dans une page lue : un bouton qui l'ouvre, ou son texte quand rien ne sait l'ouvrir. */
export function CiteButton({ text, itemId }: { text: string; itemId: string }) {
  const cites = usePageCites();
  if (!cites) return <>{text}</>;
  return (
    <button type="button" className="rich-link" data-cite={itemId} title="Ouvrir la fiche" onClick={() => cites.open(itemId)}>
      {text}
    </button>
  );
}
