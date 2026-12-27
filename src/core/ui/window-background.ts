/**
 * Fond de la fenêtre avant que la page ne soit dessinée (D-649) : le fond de l'application, dans le thème du dernier lancement. La page le
 * donne par `<meta name="theme-color">`, la partie principale le garde avec la taille de la fenêtre. Mêmes valeurs que `--bg` (jetons.css).
 */
export const WINDOW_BACKGROUND = { light: '#f3f2f0', dark: '#131211' } as const;
export type WindowBackground = (typeof WINDOW_BACKGROUND)[keyof typeof WINDOW_BACKGROUND];

/** Une des deux valeurs connues, sinon rien. Electron annonce la couleur en majuscules. */
export const windowBackground = (v: unknown): WindowBackground | undefined =>
  typeof v === 'string' ? Object.values(WINDOW_BACKGROUND).find((c) => c === v.toLowerCase()) : undefined;
