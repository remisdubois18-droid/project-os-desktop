/**
 * Le clavier suit l'écran qui s'ouvre (D-1313). Ouvrir un projet, une méthode ou l'Espace de travail retire de la page le bouton qui
 * avait le clavier : le lecteur d'écran se taisait et la touche Tab repartait du haut. Le titre du nouvel écran le reçoit, une fois pour
 * toute l'application. Rien ne bouge si l'écran garde son titre (une ligne supprimée dans une liste), si un champ ou une fenêtre a déjà
 * pris le clavier, ni si la personne vient du menu, dont le bouton est resté.
 *
 * Un écran ouvert à l'intérieur d'une page (schéma, assistant d'import) marque son titre par `data-screen-title`.
 */
import { COVERING } from '../components/covering-window';
import { ARRIVAL } from '../components/focus-back';

/** Le titre à imprimer (`PrintButton`) est aussi un `h1`, caché à l'écran. */
const shown = (el: HTMLElement): boolean => el.checkVisibility?.() ?? true;
const titleOf = (doc: Document): HTMLElement | null => {
  const first = (selector: string) => [...doc.querySelectorAll<HTMLElement>(selector)].find(shown);
  return first('main [data-screen-title]') ?? first('main h1') ?? null;
};

export function followScreens(doc: Document, root: Node, soon: (run: () => void) => void = (run) => void setTimeout(run, 60)): () => void {
  let last: { element: Element; title: HTMLElement | null } | null = null;
  let waiting = false;
  const onFocus = (e: FocusEvent): void => {
    if (e.target instanceof Element) last = { element: e.target, title: titleOf(doc) };
  };
  const place = (): void => {
    waiting = false;
    if (!last || last.element.isConnected) return;
    const active = doc.activeElement;
    if (active && active !== doc.body) return;
    const title = titleOf(doc);
    // Écran encore en chargement : son titre arrivera avec un prochain changement de la page.
    if (!title || title === last.title || doc.querySelector(COVERING)) return;
    last = null;
    if (!title.hasAttribute('tabindex')) title.setAttribute('tabindex', '-1');
    // Place provisoire : l'écran qui retrouve ensuite la ligne quittée y mène le clavier (`focusLost`).
    title.setAttribute(ARRIVAL, '');
    title.addEventListener('blur', () => title.removeAttribute(ARRIVAL), { once: true });
    title.focus({ preventScroll: true });
  };
  const observer = new MutationObserver(() => {
    if (waiting || !last || last.element.isConnected) return;
    waiting = true;
    soon(place);
  });
  doc.addEventListener('focusin', onFocus);
  observer.observe(root, { childList: true, subtree: true });
  return () => {
    doc.removeEventListener('focusin', onFocus);
    observer.disconnect();
  };
}
