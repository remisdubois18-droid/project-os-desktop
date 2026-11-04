/**
 * Frise des étapes (SM-09, §16, E05) : liste ordonnée de boutons, horizontale, verticale en fenêtre étroite. Une étape se
 * choisit d'un clic ou d'Entrée ; Alt + flèches (ou les boutons, ou le glisser natif) la déplacent, l'annonce dit sa
 * position ; ajouter, dupliquer, retirer. Sans droit d'écrire (`canEdit` faux) : la liste seule, aucun bouton d'édition.
 * Jamais de clé ni de JSON à l'écran : les clés ne servent qu'à relier le rendu à la définition.
 */
import { useEffect, useRef, useState } from 'react';
import type { PhaseDef } from '../../../core/contracts/method';
import { Button } from '../../components/ui';
import { FRISE } from './mots-methodes';

export interface PhaseTimelineProps {
  phases: readonly PhaseDef[];
  selectedKey: string | null;
  canEdit: boolean;
  /** Texte annoncé aux lecteurs d'écran (région `status`). */
  announcement: string;
  onSelect: (key: string) => void;
  onAdd: () => void;
  onMove: (key: string, delta: number) => void;
  onMoveTo: (key: string, index: number) => void;
  onDuplicate: (key: string) => void;
  onRemove: (key: string) => void;
  /** Étape dont le bouton reçoit le focus après le rendu (déplacement, retrait) ; `onFocused` l'acquitte. */
  focusKey?: string | null;
  onFocused?: () => void;
}

export function PhaseTimeline(props: PhaseTimelineProps) {
  const { phases, selectedKey, canEdit, announcement, onSelect, onAdd, onMove, onMoveTo, onDuplicate, onRemove, focusKey, onFocused } = props;
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [dragging, setDragging] = useState<string | null>(null);
  // Déplacement au clavier : le nœud est déplacé par le rendu, qui peut lui retirer le focus ; l'étape le reprend.
  const refocus = useRef<string | null>(null);
  const selectedIndex = phases.findIndex((p) => p.key === selectedKey);
  const selected = phases[selectedIndex];

  useEffect(() => {
    if (refocus.current) {
      buttons.current.get(refocus.current)?.focus();
      refocus.current = null;
    }
    if (!focusKey) return;
    buttons.current.get(focusKey)?.focus();
    onFocused?.();
  });

  const onKeyDown = (e: React.KeyboardEvent, key: string) => {
    if (!canEdit || !e.altKey) return;
    const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
    if (delta === 0) return;
    e.preventDefault();
    refocus.current = key;
    onMove(key, delta);
  };

  return (
    <section className="studio-frise" aria-label={FRISE.title}>
      {phases.length === 0 && <p className="muted">{canEdit ? FRISE.emptyEditable : FRISE.empty}</p>}
      <ol className="studio-frise-list">
        {phases.map((p, i) => (
          <li
            key={p.key}
            className={p.key === selectedKey ? 'studio-frise-step selected' : 'studio-frise-step'}
            {...(canEdit
              ? {
                  draggable: true,
                  onDragStart: (e: React.DragEvent) => {
                    setDragging(p.key);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(i));
                  },
                  onDragOver: (e: React.DragEvent) => {
                    if (dragging) e.preventDefault();
                  },
                  onDrop: (e: React.DragEvent) => {
                    e.preventDefault();
                    if (dragging && dragging !== p.key) onMoveTo(dragging, i);
                    setDragging(null);
                  },
                  onDragEnd: () => setDragging(null),
                }
              : {})}
          >
            <button
              type="button"
              ref={(el) => {
                if (el) buttons.current.set(p.key, el);
                else buttons.current.delete(p.key);
              }}
              className="studio-frise-button"
              aria-current={p.key === selectedKey ? 'step' : undefined}
              onClick={() => onSelect(p.key)}
              onKeyDown={(e) => onKeyDown(e, p.key)}
            >
              {i + 1}. {p.label}
            </button>
          </li>
        ))}
      </ol>
      {canEdit && (
        <div className="studio-frise-actions">
          <Button onClick={onAdd}>{FRISE.add}</Button>
          {selected && (
            <div role="group" aria-label={`Actions sur l’étape ${selected.label}`} className="studio-frise-selected-actions">
              <Button size="sm" variant="ghost" disabled={selectedIndex === 0} onClick={() => onMove(selected.key, -1)}>
                <span aria-hidden="true">◀ </span>
                {FRISE.earlier}
              </Button>
              <Button size="sm" variant="ghost" disabled={selectedIndex === phases.length - 1} onClick={() => onMove(selected.key, 1)}>
                {FRISE.later}
                <span aria-hidden="true"> ▶</span>
              </Button>
              <Button size="sm" onClick={() => onDuplicate(selected.key)}>
                {FRISE.duplicate}
              </Button>
              <Button size="sm" variant="danger" onClick={() => onRemove(selected.key)}>
                {FRISE.remove}
              </Button>
            </div>
          )}
        </div>
      )}
      <p className="sr-only" role="status" aria-label={FRISE.announcementLabel}>
        {announcement}
      </p>
    </section>
  );
}
