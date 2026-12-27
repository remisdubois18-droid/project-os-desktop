/**
 * Focus après un geste écrit sur place (« Créer une action », « Remettre », « Valider ») : le bouton pressé est désactivé pendant
 * l'enregistrement, puis remplacé ou retiré. Le focus qu'il portait passe à la suite du geste, sans jamais être pris à une personne
 * partie ailleurs (`focusLost`).
 */
import { focusLost, focusZone } from './focus-back';
import { focusWhenReady } from './focus-when-ready';
import { modalOpen } from './ui';

const firstButton = (zone: Element | null | undefined): HTMLElement | null => (zone?.isConnected ? zone.querySelector<HTMLElement>('button:not(:disabled)') : null);

/** La suite est déjà dans `zone` : le bouton pressé s'il y est encore (geste refusé), sinon le premier bouton, sinon la zone. */
export function focusAfterGesture(zone: HTMLElement | null, pressed: Element | null): void {
  if (!zone || !focusLost()) return;
  const back = pressed instanceof HTMLElement && zone.contains(pressed) && !pressed.matches(':disabled') ? pressed : firstButton(zone);
  if (back) back.focus();
  else focusZone(zone);
}

/** Nombre d'essais, un toutes les 50 ms : trois secondes pour relire la liste, comme `restoreFocus`. */
const TRIES = 60;
/** Attente en cours : un nouveau geste l'arrête, sinon la fin du précédent reprendrait le focus. */
let stopWaiting: () => void = () => undefined;

/**
 * Geste d'une ligne de tableau, dont la suite vient avec la relecture de la liste. À appeler au clic ; rend la fonction à appeler à la fin.
 * Enregistré : le focus va au geste suivant de la ligne, sinon à son titre, sinon à la ligne qui prend sa place, sinon à la rubrique.
 * Refusé : il revient au bouton pressé.
 */
export function rowGestureFocus(pressed: HTMLElement): (saved: boolean) => void {
  stopWaiting();
  const gestures = pressed.parentElement;
  const row = pressed.closest('tr');
  const rows = row?.parentElement;
  const index = row && rows ? [...rows.children].indexOf(row) : -1;
  const next = () => firstButton(gestures) ?? firstButton(row) ?? firstButton(rows?.children[Math.min(index, rows.children.length - 1)]) ?? rows?.closest<HTMLElement>('section');
  return (saved) => {
    stopWaiting = focusWhenReady(
      (attempt) => {
        if (modalOpen()) return null;
        if (!focusLost() && document.activeElement !== pressed) return document.activeElement as HTMLElement;
        // Enregistré mais pas encore relu : la ligne montre encore l'ancien geste.
        if (pressed.isConnected && (saved || pressed.matches(':disabled')) && attempt < TRIES - 1) return null;
        return pressed.isConnected ? pressed : next();
      },
      {
        tries: TRIES,
        settle: (el) => {
          if (!focusLost()) return true;
          el.focus();
          if (focusLost()) focusZone(el);
          return true;
        },
      },
    );
  };
}

/**
 * Geste qui retire sa ligne de la liste (terminer, reporter, retirer). À appeler au moment du geste ; `like` : le contrôle visé dans la ligne
 * voisine, celui du même geste. Une fois la ligne partie, le focus va à la ligne suivante, sinon à la précédente, sinon à la partie de l'écran.
 * Ligne restée en place, ou personne partie ailleurs : rien ne bouge.
 */
export function focusNeighbourRow(from: Element | null, like: string, rowSelector = 'li'): void {
  const row = from?.closest(rowSelector);
  if (!row) return;
  stopWaiting();
  const after: Element[] = [];
  const before: Element[] = [];
  for (let el = row.nextElementSibling; el; el = el.nextElementSibling) after.push(el);
  for (let el = row.previousElementSibling; el; el = el.previousElementSibling) before.push(el);
  const zones = [row.closest('section'), row.closest('main')];
  stopWaiting = focusWhenReady(
    () => {
      if (modalOpen()) return null;
      if (!focusLost() && !row.contains(document.activeElement)) return document.activeElement as HTMLElement;
      if (row.isConnected) return null;
      for (const el of [...after, ...before]) {
        const near = el.isConnected ? el.querySelector<HTMLElement>(like) : null;
        if (near && !near.matches(':disabled')) return near;
      }
      return zones.find((z): z is HTMLElement => z instanceof HTMLElement && z.isConnected) ?? null;
    },
    {
      tries: TRIES,
      settle: (el) => {
        if (!focusLost()) return true;
        el.focus();
        if (focusLost()) focusZone(el);
        return true;
      },
    },
  );
}
