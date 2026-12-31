/**
 * Groupe replié en petite fenêtre seulement (DSA-02, audit du 21/12/2026) : au zoom de 200 %, les étapes et les outils d'une vue
 * occupaient tout le premier écran. Sous 720 px de large, un bouton les remplace et les déplie ; au-delà, le groupe est montré
 * tel quel, sans bouton et sans changer la mise en page (`display: contents`, `accessibilite.css`).
 */
import { useId, useState, type ReactNode } from 'react';
import { Sign } from './icons';

export function SmallWindowGroup({ label, children, testId, low = false, early = false }: { /** Texte du bouton. */ label: ReactNode; children: ReactNode; testId?: string; /** Replié aussi dans une fenêtre basse (D-1291). */ low?: boolean; /** Replié dès 1 040 px, la moitié d'un écran (D-1512). */ early?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={`small-group${low ? ' is-low' : ''}${early ? ' is-early' : ''}${open ? ' is-open' : ''}`} {...(testId ? { 'data-testid': testId } : {})}>
      <button type="button" className="btn btn-secondary btn-sm small-group-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {label} <Sign kind={open ? 'open' : 'closed'} />
      </button>
      <div className="small-group-body" id={id}>
        {children}
      </div>
    </div>
  );
}
