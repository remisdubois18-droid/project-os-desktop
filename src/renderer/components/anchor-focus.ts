/**
 * Arrivée sur une ligne précise (D-332, limite de D-320 levée) : un écran ouvert depuis le registre des décisions avec un repère
 * (`anchor`) s'y place, la met en évidence et y pose le focus clavier, au lieu de s'ouvrir en tête. La ligne porte
 * `data-anchor="<repère>"`. Fait une fois par repère, dès que l'écran est prêt (données lues) ; un repère absent de l'écran est
 * ignoré (ligne supprimée, filtre) : l'écran reste en tête, rien n'est inventé.
 *
 * `token` (facultatif) : objet de la demande d'ouverture (paramètre d'ouverture d'un onglet, état d'une rubrique). Une demande
 * déjà montrée ne l'est plus, même si l'écran est remonté (fiche relue, retour sur l'onglet) : le focus n'est jamais repris.
 */
import { useEffect, useRef } from 'react';
import { unfoldAround } from './SectionFold';
import './anchor-focus.css';

export const ANCHOR_TARGET_CLASS = 'anchor-target';
/** Carte « Archive du projet » de la Fiche projet : un écran d'un autre module peut y mener. */
export const PROJECT_ARCHIVE_ANCHOR = 'archive-du-projet';
/** Carte « Version de la méthode » de la Fiche projet. */
export const METHOD_VERSION_ANCHOR = 'version-de-la-methode';
/** D-1511 : la section « À replanifier » de la rubrique « Temps », ouverte dépliée par un lien de « Charge » ou de « Charge partagée ». */
export const REPLAN_ANCHOR = 'a-replanifier';

/** Élément de l'écran qui porte ce repère (comparaison exacte, sans sélecteur construit à partir du repère). */
export function findAnchor(root: ParentNode, anchor: string): HTMLElement | null {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-anchor]'))) if (el.getAttribute('data-anchor') === anchor) return el;
  return null;
}

/** Place l'écran sur la ligne du repère : défilement, mise en évidence (retirée quand le focus la quitte) et focus. */
export function showAnchor(el: HTMLElement): void {
  unfoldAround(el);
  if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
  el.scrollIntoView?.({ block: 'center' });
  el.classList.add(ANCHOR_TARGET_CLASS);
  el.addEventListener('blur', () => el.classList.remove(ANCHOR_TARGET_CLASS), { once: true });
  el.focus({ preventScroll: true });
}

/** Demandes d'ouverture déjà montrées (objets de demande, oubliés avec elles). */
const shownRequests = new WeakSet<object>();

export function useAnchorFocus(anchor: string | null | undefined, ready: boolean, token?: object | null): void {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!anchor || !ready || done.current === anchor || (token && shownRequests.has(token))) return;
    const el = findAnchor(document, anchor);
    if (!el) return;
    done.current = anchor;
    if (token) shownRequests.add(token);
    showAnchor(el);
  }, [anchor, ready, token]);
}
