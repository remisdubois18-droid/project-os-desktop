/**
 * Renommer sur place (D-913) : double-clic ou F2 sur le nom, Entrée ou un clic ailleurs garde, Échap rend l'ancien nom. Un nom vidé n'est
 * jamais gardé.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { focusWhenReady } from './focus-when-ready';

export const RENAME_HINT = 'Double-clic ou F2 pour renommer';

export function useInlineName() {
  const [editing, setEditing] = useState<string | null>(null);
  const own = useId();
  const place = (id: string) => `${own}${id}`;
  return {
    editing,
    /** Fini au clavier, le nom reprend le curseur. */
    stop: (keyboard?: boolean) => {
      if (keyboard && editing !== null) focusWhenReady(() => document.querySelector<HTMLElement>(`[data-rename="${CSS.escape(place(editing))}"]`));
      setEditing(null);
    },
    start: setEditing,
    /** Sur le bouton ou le texte qui porte le nom. */
    openers: (id: string) => ({
      'data-rename': place(id),
      onDoubleClick: () => setEditing(id),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key !== 'F2') return;
        e.preventDefault();
        setEditing(id);
      },
    }),
  };
}

export function InlineNameInput({ value, label, maxLength = 120, onRename, onDone, className = '' }: { value: string; /** Nom lu du champ. */ label: string; maxLength?: number; onRename: (name: string) => void; /** `keyboard` : fini au clavier, le nom reprend le curseur. */ onDone: (keyboard: boolean) => void; className?: string }): ReactNode {
  const [text, setText] = useState(value);
  // Entrée ferme le champ, qui perd alors le curseur : une seule fin.
  const over = useRef(false);
  const finish = (keep: boolean, keyboard: boolean) => {
    if (over.current) return;
    over.current = true;
    const next = text.trim();
    if (keep && next && next !== value) onRename(next);
    onDone(keyboard);
  };
  return (
    <input
      className={`inline-name-input ${className}`}
      aria-label={label}
      value={text}
      maxLength={maxLength}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={() => finish(true, false)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault();
        finish(e.key === 'Enter', true);
      }}
    />
  );
}
