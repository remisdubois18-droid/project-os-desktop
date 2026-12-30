/**
 * Menu déroulant (R8 du chantier U, constat 19 de l'audit ; corrigé et étendu par TL2, étape 1) : rôles `menu` et `menuitem`,
 * `aria-haspopup`, `aria-expanded`, `aria-controls`. Entrée, Espace ou flèche bas ouvrent et placent le focus sur la première
 * entrée ; flèches haut et bas, Début et Fin circulent ; Échap ferme **le menu seul** et rend le focus au bouton ; Tab et
 * Maj + Tab ferment et laissent le focus suivre l'ordre naturel ; un choix rend d'abord le focus au bouton, puis agit : une fenêtre
 * qu'il ouvre rend donc le focus au bouton à sa fermeture, même si l'entrée a disparu. Le clic ailleurs ferme (et rend le focus au
 * bouton si rien d'autre ne l'a pris). Options facultatives, que les appelants actuels ne passent pas : entrée désactivée avec sa
 * raison (lue, atteignable aux flèches, Entrée ne fait rien), séparateur, identifiants d'essai, rappel de fermeture, liste
 * flottante (position fixe, recalculée au défilement et au redimensionnement) pour un bouton placé dans un conteneur qui défile.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from './ui';
import { Sign } from './icons';

export interface MenuEntry {
  key: string;
  label: ReactNode;
  onSelect(): void;
  /** Identifiant d'essai de l'entrée. */
  testId?: string;
  /** Entrée indisponible : la raison est écrite sous l'entrée et lue avec elle ; l'entrée reste atteignable, choisir ne fait rien. */
  disabled?: string;
  /** Trait de séparation avant l'entrée. */
  separatorBefore?: boolean;
}

export interface MenuButtonProps {
  label: ReactNode;
  ariaLabel?: string;
  entries: MenuEntry[];
  /** Identifiant d'essai du bouton. */
  testId?: string;
  size?: 'sm';
  /** Bouton de création de la page : Ctrl + N l'ouvre. */
  shortcut?: 'new' | undefined;
  /** Geste principal de la page. */
  primary?: boolean;
  /** Bouton réduit à son contenu (une icône, des initiales) : pas de flèche ; `ariaLabel` porte le nom. */
  bare?: boolean;
  /** Liste en position fixe, calée sur le bouton : jamais coupée par un conteneur qui défile. */
  floating?: boolean;
  /** Appelé à la fermeture du menu (choix, Échap, Tab, clic ailleurs). */
  onClose?: () => void;
  /** Pour l'essai de rendu statique : le menu est ouvert d'emblée. */
  defaultOpen?: boolean;
}

/** Flèches, Début et Fin dans une liste de choix ouverte. */
export function moveInMenu(e: KeyboardEvent, buttons: readonly HTMLButtonElement[]): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  if (buttons.length === 0) return;
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : e.key === 'ArrowDown' ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
  buttons[next]?.focus();
}

/** Les lignes d'un menu, celles d'un bouton comme celles d'un clic droit. */
export function MenuEntries({ entries, listId, onPick }: { entries: readonly MenuEntry[]; listId: string; onPick: (entry: MenuEntry) => void }) {
  return entries.map((entry, i) => {
    // Une même raison sur des entrées qui se suivent ne s'écrit qu'une fois, sous la dernière ; chacune la lit.
    let last = i;
    while (entry.disabled && entries[last + 1]?.disabled === entry.disabled) last++;
    const reasonId = `${listId}-${entries[last]!.key}-why`;
    return (
      <li key={entry.key} role="none">
        {entry.separatorBefore && <hr role="separator" style={{ margin: '4px 0', border: 0, borderTop: '1px solid var(--border)' }} />}
        <button
          type="button"
          role="menuitem"
          {...(entry.testId ? { 'data-testid': entry.testId } : {})}
          {...(entry.disabled ? { 'aria-disabled': 'true' as const, 'aria-describedby': reasonId, style: { color: 'var(--muted)', cursor: 'default' } } : {})}
          onClick={() => {
            if (!entry.disabled) onPick(entry);
          }}
        >
          {entry.label}
        </button>
        {entry.disabled && last === i && (
          <span id={reasonId} className="small muted" style={{ display: 'block', padding: '0 10px 6px' }}>
            {entry.disabled}
          </span>
        )}
      </li>
    );
  });
}

// Le rendu statique (essais) n'exécute aucun effet : pas d'avertissement de mise en page côté serveur.
const useLayoutEffectSafe = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const GAP = 4;
const MARGIN = 8;

export function MenuButton({ label, ariaLabel, entries, testId, size, shortcut, primary = false, bare = false, floating = false, onClose, defaultOpen = false }: MenuButtonProps) {
  const [open, setOpen] = useState(defaultOpen);
  const anchor = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // Le bouton est celui que `Button` rend dans l'ancre : repéré par son rôle, sans lui passer de référence.
  const trigger = { get current() { return anchor.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]') ?? null; } };
  const listId = useId();
  const buttonId = `${listId}-button`;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const items = (): HTMLButtonElement[] => [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];

  // Cale la liste sur le bouton : alignée à droite comme avant, au-dessus si elle ne tient pas en dessous, bornée à la fenêtre.
  const place = () => {
    const l = list.current;
    const t = trigger.current;
    if (!l || !t) return;
    const r = t.getBoundingClientRect();
    // Mesure à vide : la largeur naturelle de la liste ne dépend pas de la place laissée à droite par la position précédente.
    l.style.left = '0px';
    l.style.top = '0px';
    l.style.maxHeight = `${Math.max(120, window.innerHeight - 2 * MARGIN)}px`;
    l.style.overflowY = 'auto';
    // Sous un titre de colonne qui suit la page (D-1295), « position: fixed » partirait de ce titre et serait coupée par le tableau :
    // la liste passe alors devant tout, où ses mesures repartent du coin de la fenêtre.
    const origin = l.getBoundingClientRect();
    if ((origin.left !== 0 || origin.top !== 0) && !l.popover) {
      Object.assign(l.style, { bottom: 'auto', color: getComputedStyle(l).color });
      l.popover = 'manual';
      l.showPopover();
    }
    const w = l.offsetWidth;
    const h = l.offsetHeight;
    // Un bouton trop près de la barre de gauche ouvre sa liste vers la droite, au lieu de recouvrir la barre.
    const pageLeft = t.closest('main')?.getBoundingClientRect().left ?? 0;
    const wanted = r.right - w < pageLeft ? r.left : r.right - w;
    const left = Math.min(Math.max(MARGIN, wanted), Math.max(MARGIN, window.innerWidth - w - MARGIN));
    let top = r.bottom + GAP;
    if (top + h > window.innerHeight - MARGIN) top = r.top - GAP - h >= MARGIN ? r.top - GAP - h : Math.max(MARGIN, window.innerHeight - MARGIN - h);
    l.style.left = `${left}px`;
    l.style.top = `${top}px`;
  };

  useLayoutEffectSafe(() => {
    if (!open) return;
    if (floating) {
      place();
      window.addEventListener('resize', place);
      window.addEventListener('scroll', place, true);
    }
    items()[0]?.focus();
    return () => {
      if (floating) {
        window.removeEventListener('resize', place);
        window.removeEventListener('scroll', place, true);
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (anchor.current && !anchor.current.contains(e.target as Node)) {
        setOpen(false);
        onCloseRef.current?.();
        // Un clic sur une zone sans contrôle laisserait le focus sur la page : il revient au bouton.
        setTimeout(() => {
          const active = document.activeElement;
          if (!active || active === document.body || !active.isConnected) trigger.current?.focus();
        }, 0);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  /** Ferme le menu et rend le focus au bouton. */
  const close = () => {
    trigger.current?.focus();
    setOpen(false);
    onCloseRef.current?.();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' && e.target === trigger.current) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'Tab') {
      // Le focus passe au bouton avant que le navigateur ne déplace le focus : Tab va à ce qui suit le bouton, Maj + Tab à ce qui le précède.
      close();
      return;
    }
    moveInMenu(e, items());
  };

  return (
    <div className="menu-anchor" ref={anchor} onKeyDown={onKeyDown}>
      <Button
        aria-haspopup="menu"
        aria-expanded={open}
        {...(open ? { id: buttonId, 'aria-controls': listId } : {})}
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={ariaLabel}
        {...(testId ? { 'data-testid': testId } : {})}
        {...(size ? { size } : {})}
        {...(shortcut ? { 'data-shortcut': shortcut, 'aria-keyshortcuts': 'Control+N' } : {})}
        {...(primary ? { variant: 'primary' as const } : {})}
        {...(bare ? { className: 'btn-bare' } : {})}
      >
        {label}
        {!bare && (
          <>
            {' '}
            <Sign kind="open" />
          </>
        )}
      </Button>
      {open && (
        <ul
          className="menu"
          role="menu"
          aria-labelledby={buttonId}
          id={listId}
          ref={list}
          {...(floating ? { style: { position: 'fixed', right: 'auto', top: 0, left: 0, margin: 0 } } : {})}
        >
          <MenuEntries
            entries={entries}
            listId={listId}
            onPick={(entry) => {
              // Le focus revient d'abord au bouton : une fenêtre ouverte par le choix le lui rendra à sa fermeture.
              trigger.current?.focus();
              setOpen(false);
              onCloseRef.current?.();
              entry.onSelect();
            }}
          />
        </ul>
      )}
    </div>
  );
}
