/**
 * Infobulle d'un mot métier gardé (NOV-04, audit du 21/12/2026) : un petit « ? » après le mot. Son explication vient du lexique unique
 * (`src/core/ui/lexique.ts`). Elle paraît au survol, au clavier (focus) et au clic ; Échap la ferme sans fermer la fenêtre autour.
 */
import { useEffect, useId, useState } from 'react';
import { BUSINESS_WORDS, type BusinessWord } from '../../core/ui/lexique';
import './word-help.css';

export function WordHelp({ word }: { word: BusinessWord }) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { label, meaning } = BUSINESS_WORDS[word];
  const open = hovered || focused;
  // Échap ferme d'abord la bulle, même ouverte à la souris avec le focus ailleurs dans la fenêtre.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      setHovered(false);
      setFocused(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  return (
    <span className="word-help" data-word-help={word} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <button
        type="button"
        className="word-help-button"
        aria-label={`Que veut dire « ${label} » ?`}
        aria-describedby={id}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={() => setFocused(true)}
      >
        ?
      </button>
      <span role="tooltip" id={id} className="word-help-bubble" hidden={!open}>
        {meaning}
      </span>
    </span>
  );
}
