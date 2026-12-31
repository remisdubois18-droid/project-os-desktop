/**
 * Raccourcis clavier de toute l'application (ERG-18, audit du 21/12/2026), en plus de Ctrl + K (`features/search`) :
 * - Ctrl + N : le bouton de création de la page (`data-shortcut="new"`) ;
 * - Ctrl + S : le bouton « Enregistrer » de la saisie en cours (`data-shortcut="save"`), jamais celui d'une décision ;
 * - Ctrl + 1 à 5 : les cinq parties, dans l'ordre de la barre du haut ;
 * - Ctrl + Maj + 1 à 8 : les espaces du projet affiché, dans l'ordre de son menu (D-601) ;
 * - Ctrl + / : la liste de tous les raccourcis (D-601). Maj est accepté : « / » le demande sur un clavier français.
 *
 * Toujours avec Ctrl : une lettre seule gênerait la saisie et la commande vocale (WCAG 2.1.4). Alt n'est jamais accepté : sur un
 * clavier français, AltGr s'annonce comme Ctrl + Alt et sert à écrire « # », « { », « [ »… Les chiffres sont lus par la touche
 * (`code`) : la rangée du haut donne « & é " ' ( » sans Maj. Un raccourci clique le bouton visible : mêmes contrôles, même garde.
 */
export type AppShortcut = { kind: 'new' } | { kind: 'save' } | { kind: 'space'; index: number } | { kind: 'project-space'; index: number } | { kind: 'help' };

export type ShortcutKey = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'isComposing' | 'defaultPrevented'>;

export function appShortcut(e: ShortcutKey): AppShortcut | null {
  if (e.defaultPrevented || e.repeat || e.isComposing) return null;
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  if (e.key === '/') return { kind: 'help' };
  if (e.shiftKey) {
    const space = /^Digit([1-8])$/.exec(e.code);
    return space ? { kind: 'project-space', index: Number(space[1]) - 1 } : null;
  }
  // Pavé numérique sans Verr Num : Ctrl + Fin ou Ctrl + flèche, qui servent à écrire, gardent leur rôle.
  const digit = /^Digit([1-5])$/.exec(e.code) ?? (/^[1-5]$/.test(e.key) ? /^Numpad([1-5])$/.exec(e.code) : null);
  if (digit) return { kind: 'space', index: Number(digit[1]) - 1 };
  const key = e.key.toLowerCase();
  if (key === 'n') return { kind: 'new' };
  if (key === 's') return { kind: 'save' };
  return null;
}

const shown = (b: HTMLButtonElement): boolean => !b.closest('[inert]') && (typeof b.checkVisibility !== 'function' || b.checkVisibility({ visibilityProperty: true }));

/** Bouton de création de la page affichée, s'il y en a un. */
export function newButton(root: ParentNode = document): HTMLButtonElement | null {
  return [...root.querySelectorAll<HTMLButtonElement>('button[data-shortcut="new"]')].find((b) => shown(b) && !b.disabled) ?? null;
}

/** Bouton de l'espace n du menu du projet affiché ; il est cliqué même si le menu est replié, avec les mêmes gardes qu'à la souris. */
export function projectSpaceButton(index: number, root: ParentNode = document): HTMLButtonElement | null {
  return root.querySelectorAll<HTMLButtonElement>('.project-spaces-list > li > button')[index] ?? null;
}

const marked = (b: HTMLButtonElement): boolean => b.dataset.shortcut === 'save';
/** Tout bouton qui se dit d'enregistrement : il arrête la recherche, même quand Ctrl + S n'a pas le droit de le cliquer. */
const saves = (b: HTMLButtonElement): boolean => marked(b) || /^Enregistrer(\s|$)/.test((b.textContent ?? '').trim());

/** `auto` : la fiche s'enregistre seule (D-478, `data-autosave`) ; `none` : Ctrl + S ne sert pas ici ; `idle` : le bouton est grisé ; `several` : la personne doit d'abord entrer dans son champ. */
export type SaveTarget = HTMLButtonElement | 'auto' | 'none' | 'idle' | 'several';

/**
 * Bouton que Ctrl + S clique, parmi ceux que l'écran a marqués `data-shortcut="save"` : une saisie en cours, un brouillon, un
 * réglage. **Jamais marqués** : une décision, un visa, un bulletin, un arbitrage, un export, qui demandent un geste voulu.
 * Depuis le champ où l'on écrit, le plus proche bouton d'enregistrement décide ; un formulaire qui n'en a pas ne laisse pas
 * chercher ailleurs. Sans champ actif, l'écran (ou la fenêtre ouverte) n'est enregistré que s'il a un seul bouton.
 */
export function saveButton(active: Element | null = document.activeElement, root: ParentNode = document): SaveTarget {
  const dialogs = root.querySelectorAll('[role="dialog"][aria-modal="true"]');
  const scope: ParentNode = dialogs[dialogs.length - 1] ?? root;
  if (dialogs.length > 0 && scope.querySelector('[data-autosave]')) return 'auto';
  const within = (el: ParentNode) => [...el.querySelectorAll<HTMLButtonElement>('button')].filter((b) => shown(b) && saves(b));
  let found: HTMLButtonElement[] = [];
  for (let el = active && scope.contains(active) ? active : null; el && found.length === 0; el = el === scope ? null : el.parentElement) {
    found = within(el);
    if (found.length === 0 && (el as Element).matches('[data-autosave]')) return 'auto';
    if (found.length > 0 || el.tagName !== 'FORM') continue;
    found = [...(el as HTMLFormElement).elements].filter((b): b is HTMLButtonElement => b.tagName === 'BUTTON' && saves(b as HTMLButtonElement));
    if (found.length === 0) return 'none';
  }
  if (found.length === 0) found = within(scope);
  if (found.length === 0 && scope.querySelector('[data-autosave]')) return 'auto';
  if (found.length > 1) return 'several';
  const only = found[0];
  if (!only || !marked(only)) return 'none';
  return only.disabled ? 'idle' : only;
}
