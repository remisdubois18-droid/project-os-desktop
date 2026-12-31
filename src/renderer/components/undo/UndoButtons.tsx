/**
 * Boutons « Annuler » et « Rétablir » d'un éditeur, avec Ctrl+Z et Ctrl+Y (D-1109). Dans un champ de saisie, le raccourci reste celui du
 * champ : il défait la frappe, sauf dans les champs que l'éditeur désigne (`fields`, D-1160). Une fenêtre ouverte par-dessus l'éditeur garde aussi le clavier pour elle.
 */
import { COVERING } from '../covering-window';
import { useEffect, useRef, useState } from 'react';
import { Sign } from '../icons';
import { Button, topModal } from '../ui';
import { canRedo, canUndo, type Depths, type UndoStep } from './undo-history';
import './undo.css';

const TYPING = 'input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]';

export function UndoButtons({ history, onStep, disabled = false, compact = false, fields, within, className }: {
  history: Depths;
  onStep: (step: UndoStep) => void;
  disabled?: boolean;
  /** Dessins seuls : l'écran a déjà un bouton « Annuler » qui le ferme. */
  compact?: boolean;
  /** Champs (sélecteur) dont la frappe est dans cette pile : le raccourci y vaut pour tout l'éditeur. */
  fields?: string;
  /** Bloc (sélecteur) autour des boutons, hors duquel le raccourci ne vaut pas : plusieurs champs d'un même écran ont chacun leur pile (D-1261). */
  within?: string;
  className?: string;
}) {
  const group = useRef<HTMLSpanElement>(null);
  const [said, setSaid] = useState({ text: '', turn: 0 });
  const can = { undo: canUndo(history), redo: canRedo(history) };
  const step = (kind: UndoStep) => {
    if (disabled || !can[kind]) return;
    onStep(kind);
    setSaid((s) => ({ text: kind === 'undo' ? 'Dernière modification annulée.' : 'Modification rétablie.', turn: s.turn + 1 }));
  };
  const latest = useRef({ step, fields, within });
  useEffect(() => {
    latest.current = { step, fields, within };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const isRedo = (key === 'y' && !e.shiftKey) || (key === 'z' && e.shiftKey);
      if (key !== 'z' && !isRedo) return;
      const here = group.current;
      if (!here || !here.checkVisibility() || here.closest('fieldset:disabled')) return;
      const block = latest.current.within;
      if (block && !(e.target instanceof Node && here.closest(block)?.contains(e.target))) return;
      const field = e.target instanceof Element ? e.target.closest(TYPING) : null;
      if (field && !(latest.current.fields && field.matches(latest.current.fields))) return;
      const top = topModal() ?? [...document.querySelectorAll(COVERING)].at(-1);
      if (top && !top.contains(here)) return;
      e.preventDefault();
      latest.current.step(isRedo ? 'redo' : 'undo');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const size = compact ? { size: 'sm' as const, variant: 'ghost' as const } : { size: 'sm' as const };
  return (
    <span className={`undo-pair ${className ?? ''}`.trim()} role="group" aria-label="Annuler ou rétablir" ref={group}>
      <Button {...size} disabled={disabled} atEdge={!can.undo} aria-label="Annuler la dernière modification" title="Annuler la dernière modification (Ctrl+Z)" onClick={() => step('undo')}>
        <Sign kind="undo" /> {!compact && 'Annuler'}
      </Button>
      <Button {...size} disabled={disabled} atEdge={!can.redo} aria-label="Rétablir la modification annulée" title="Rétablir la modification annulée (Ctrl+Y)" onClick={() => step('redo')}>
        <Sign kind="redo" /> {!compact && 'Rétablir'}
      </Button>
      <span className="sr-only" role="status">
        <span key={said.turn}>{said.text}</span>
      </span>
    </span>
  );
}
