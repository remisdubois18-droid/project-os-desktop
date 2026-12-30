/**
 * Hauteur d'une barre collée en haut de la page, donnée à la feuille de style (D-1295) : la ligne de titres d'un tableau se place
 * dessous, jamais dedans. Une barre qui passe sur deux lignes dans une petite fenêtre est mesurée de nouveau.
 */
const root = () => document.documentElement.style;

/** `ref` d'une barre, à créer une fois, hors du composant. */
export const publishBarHeight = (property: `--${string}`) => (bar: HTMLElement | null) => {
  if (!bar) return undefined;
  const observer = new ResizeObserver(() => root().setProperty(property, `${Math.ceil(bar.getBoundingClientRect().height)}px`));
  observer.observe(bar);
  return () => {
    observer.disconnect();
    root().removeProperty(property);
  };
};
