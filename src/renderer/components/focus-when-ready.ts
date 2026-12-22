/**
 * Focus sur un contrôle qui n'est pas encore à l'écran (RCI-09, audit du 21/12/2026) : une relecture, une fenêtre qui se ferme ou une fiche qui
 * change laissent un court instant sans la cible. Reprises espacées et bornées ; rend l'arrêt, à appeler au démontage si l'écran peut partir avant.
 */
export interface FocusWhenReadyOptions {
  /** Nombre d'essais (30 par défaut). */
  tries?: number;
  /** Délai entre deux essais, en millisecondes (50 par défaut). */
  everyMs?: number;
  /** Délai avant le premier essai ; absent : tout de suite. */
  firstMs?: number;
  /** Vrai : la cible a bien pris le focus, ou il ne faut plus la chercher. Par défaut, la cible trouvée reçoit le focus et c'est fini. */
  settle?: (el: HTMLElement) => boolean;
}

export function focusWhenReady(find: (attempt: number) => HTMLElement | null | undefined, options: FocusWhenReadyOptions = {}): () => void {
  const { tries = 30, everyMs = 50, firstMs, settle } = options;
  let timer = 0;
  let attempt = 0;
  const look = () => {
    const el = find(attempt);
    if (el) {
      if (settle ? settle(el) : (el.focus(), true)) return;
    }
    if (++attempt < tries) timer = window.setTimeout(look, everyMs);
  };
  if (firstMs === undefined) look();
  else timer = window.setTimeout(look, firstMs);
  return () => window.clearTimeout(timer);
}
