/**
 * Gestes principaux d'une rubrique (D-646) : toujours à droite du titre de la page. La rubrique garde ses boutons dans son code ; `PageActions`
 * les pose dans l'en-tête que le projet ouvert fournit. Hors d'un projet (essais, page seule), ils restent à leur place.
 */
import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { besideBridge } from '../api/beside';

const Slot = createContext<HTMLElement | null>(null);
/** Donné par la page du projet : l'emplacement, dans son en-tête. */
export const PageActionsSlot = Slot.Provider;

const ExportSlot = createContext<HTMLElement | null>(null);
/** Donné par la page (projet ou page commune) : l'emplacement au bout de sa ligne de titre. */
export const PageExportSlot = ExportSlot.Provider;

/** « Exporter… » d'une page (D-1286) : toujours au bout de la ligne du titre, à la même taille. Hors d'une page, il reste à sa place. */
export function PageExport({ children }: { children: ReactNode }) {
  const slot = useContext(ExportSlot);
  // La fenêtre « à côté » n'écrit aucun fichier (D-1393).
  if (besideBridge()) return null;
  return slot ? createPortal(children, slot) : <>{children}</>;
}

export function PageActions({ children }: { children: ReactNode }) {
  const slot = useContext(Slot);
  return slot ? createPortal(children, slot) : <div className="page-actions">{children}</div>;
}
