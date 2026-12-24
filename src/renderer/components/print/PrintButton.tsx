/**
 * Bouton « Imprimer » commun (BAO-16, étape 4, UC-15, UC-21) : imprime **l'écran** par la boîte d'impression du système
 * (`window.print()`), limité à une zone. Seulement pour le tableau de bord et le portefeuille (D-262 : pas le compte
 * rendu).
 *
 * La zone porte `data-print-root="<nom>"`. Au clic : la zone reçoit `data-print-active`, `<html>` reçoit la classe
 * `pos-printing`, puis `window.print()` ; la marque est retirée à l'événement `afterprint` **et** dans un `finally`
 * (même après une erreur). `print.css` ne cache le reste de la fenêtre que sous `@media print` **et** cette classe : ni le
 * menu ni la mise en page de l'espace ne sont touchés. Rien n'est lu ni écrit : aucun appel au serveur.
 *
 * `PrintHeading` : titre imprimé en tête de la zone (le titre du projet est hors de la zone à l'écran), invisible à l'écran.
 */
import { Button } from '../ui';
import './print.css';

/** Classe posée sur `<html>` pendant l'impression. */
export const PRINTING_CLASS = 'pos-printing';
/** Attribut posé sur la zone imprimée pendant l'impression. */
export const PRINT_ACTIVE_ATTR = 'data-print-active';

/**
 * Imprime la zone `data-print-root="<root>"` ; rend `false` (sans rien imprimer) si elle est absente. `win` : fenêtre
 * (paramètre des essais).
 */
export function printZone(root: string, win: Window = window): boolean {
  const doc = win.document;
  const zone = [...doc.querySelectorAll<HTMLElement>('[data-print-root]')].find((el) => el.dataset.printRoot === root);
  if (!zone) return false;
  const html = doc.documentElement;
  // Audit du 21/12/2026 (ERG-11) : un bloc replié de la zone (« Voir le détail » du tableau de bord) est imprimé déplié, puis
  // replié de nouveau : l'impression montre tout ce que l'écran range, sans changer le choix de la personne.
  const folded = typeof zone.querySelectorAll === 'function' ? [...zone.querySelectorAll<HTMLDetailsElement>('details:not([open])')] : [];
  const clear = () => {
    html.classList.remove(PRINTING_CLASS);
    zone.removeAttribute(PRINT_ACTIVE_ATTR);
    for (const d of folded) d.open = false;
    folded.length = 0;
    win.removeEventListener('afterprint', clear);
  };
  for (const d of folded) d.open = true;
  zone.setAttribute(PRINT_ACTIVE_ATTR, '');
  html.classList.add(PRINTING_CLASS);
  win.addEventListener('afterprint', clear);
  try {
    win.print();
  } finally {
    clear();
  }
  return true;
}

export function PrintButton({ root, label = 'Imprimer' }: { root: string; label?: string }) {
  return (
    <Button size="sm" onClick={() => printZone(root)} data-print={root} title="Imprimer cet écran (boîte d’impression du système)">
      {label}
    </Button>
  );
}

/** Titre de la zone, imprimé seulement ; `warning` : ce que l'écran dit hors de la zone et que la page doit porter. */
export function PrintHeading({ title, subtitle, warning }: { title: string; subtitle?: string; warning?: string | undefined }) {
  return (
    <header className="print-heading" aria-hidden="true">
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
      {warning && (
        <p>
          <strong>{warning}</strong>
        </p>
      )}
    </header>
  );
}
