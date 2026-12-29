/**
 * Frise des étapes (SM-09, §16, E05) : liste ordonnée de boutons, horizontale, verticale en fenêtre étroite. Une étape se
 * choisit d'un clic ou d'Entrée ; Alt + flèches (ou les boutons, ou le glisser natif) la déplacent, l'annonce dit sa
 * position ; ajouter, dupliquer, retirer. D-763 : `below` pose sous chaque étape ses documents, réunions et validations, et `end` la fin du
 * projet : la frise devient le schéma de la méthode.
 * Jamais de clé ni de JSON à l'écran : les clés ne servent qu'à relier le rendu à la définition.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { InlineNameInput, RENAME_HINT, useInlineName } from '../../components/inline-name';
import { Button } from '../../components/ui';
import { FRISE } from './mots-methodes';

export interface PhaseTimelineProps {
  phases: MethodDefinition['phases'];
  selectedKey: string | null;
  /** Texte annoncé aux lecteurs d'écran (région `status`). */
  announcement: string;
  onSelect: (key: string) => void;
  onAdd: () => void;
  onMove: (key: string, delta: number) => void;
  onMoveTo: (key: string, index: number) => void;
  onDuplicate: (key: string) => void;
  onRemove: (key: string) => void;
  /** Nom changé sur la case (D-913) ; absent : le geste n'est pas offert. */
  onRename?: (key: string, label: string) => void;
  /** Numéro du geste annoncé : deux annonces de même texte de suite sont relues (la région est vidée puis remplie). */
  announcementId?: number;
  /** Étape dont le bouton reçoit le focus après le rendu (déplacement, retrait) ou `ADD_STEP_FOCUS` (« Ajouter une étape ») ; `onFocused` l'acquitte. */
  focusKey?: string | null;
  onFocused?: () => void;
  /** Contenu de la colonne de l'étape, sous son bouton (rang de l'étape). */
  below?: (index: number) => ReactNode;
  /** Dernière colonne, après la dernière étape. */
  end?: ReactNode;
}

/** Cible de mise au point : le bouton « Ajouter une étape » (frise vide après un retrait). Une clé d'étape ne contient jamais « @ ». */
export const ADD_STEP_FOCUS = '@add';

export function PhaseTimeline(props: PhaseTimelineProps) {
  const { phases, selectedKey, announcement, announcementId = 0, onSelect, onAdd, onMove, onMoveTo, onDuplicate, onRemove, onRename, focusKey, onFocused, below, end } = props;
  const names = useInlineName();
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const [dragging, setDragging] = useState<string | null>(null);
  // Déplacement au clavier : le nœud est déplacé par le rendu, qui peut lui retirer le focus ; l'étape le reprend.
  const refocus = useRef<string | null>(null);
  const selectedIndex = phases.findIndex((p) => p.key === selectedKey);
  const selected = phases[selectedIndex];
  const root = useRef<HTMLElement>(null);
  // Bouton « plus tôt / plus tard » actionné : s'il se désactive (extrémité atteinte), le focus passe à l'autre bouton, sinon à l'étape.
  const movedBy = useRef<'earlier' | 'later' | null>(null);

  useEffect(() => {
    if (refocus.current) {
      buttons.current.get(refocus.current)?.focus();
      refocus.current = null;
    }
    if (movedBy.current) {
      const pressed = movedBy.current;
      movedBy.current = null;
      const pick = (which: string) => root.current?.querySelector<HTMLButtonElement>(`button[data-move="${which}"]:not(:disabled)`) ?? null;
      const target = pick(pressed) ?? pick(pressed === 'earlier' ? 'later' : 'earlier') ?? (selected ? (buttons.current.get(selected.key) ?? null) : null);
      target?.focus();
    }
    if (!focusKey) return;
    (focusKey === ADD_STEP_FOCUS ? root.current?.querySelector<HTMLButtonElement>('button[data-add-step]') : buttons.current.get(focusKey))?.focus();
    onFocused?.();
  });

  // Annonce relue à chaque geste, même identique : la région est vidée puis remplie.
  const [spoken, setSpoken] = useState(announcement);
  const firstAnnouncement = useRef(true);
  useEffect(() => {
    if (firstAnnouncement.current) {
      firstAnnouncement.current = false;
      return;
    }
    setSpoken('');
    if (!announcement) return;
    const t = setTimeout(() => setSpoken(announcement), 60);
    return () => clearTimeout(t);
  }, [announcement, announcementId]);

  const onKeyDown = (e: React.KeyboardEvent, key: string) => {
    if (e.key === 'F2' && onRename) names.start(key);
    if (!e.altKey) return;
    const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
    if (delta === 0) return;
    e.preventDefault();
    // Sans effet (première ou dernière position) : rien n'est armé, le focus ne sera repris à aucun rendu ultérieur.
    const at = phases.findIndex((p) => p.key === key);
    if (at + delta < 0 || at + delta >= phases.length) return;
    refocus.current = key;
    onMove(key, delta);
  };

  return (
    <section className="studio-frise" aria-label={FRISE.title} ref={root}>
      <div className="studio-frise-actions">
        <Button data-add-step onClick={onAdd}>
          {FRISE.add}
        </Button>
        {selected && (
          <div role="group" aria-label={`Actions sur l’étape ${selected.label}`} className="studio-frise-selected-actions">
            <Button
              size="sm"
              variant="ghost"
              data-move="earlier"
              disabled={selectedIndex === 0}
              onClick={() => {
                movedBy.current = 'earlier';
                onMove(selected.key, -1);
              }}
            >
              <span aria-hidden="true">◀ </span>
              {FRISE.earlier}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-move="later"
              disabled={selectedIndex === phases.length - 1}
              onClick={() => {
                movedBy.current = 'later';
                onMove(selected.key, 1);
              }}
            >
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
      {phases.length === 0 && <p className="muted">{FRISE.emptyEditable}</p>}
      <ol className={below ? 'studio-frise-list studio-map-list' : 'studio-frise-list'}>
        {phases.map((p, i) => (
          <li
            key={p.key}
            className={p.key === selectedKey ? 'studio-frise-step selected' : 'studio-frise-step'}
            onDragOver={(e) => {
              if (dragging) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging && dragging !== p.key) onMoveTo(dragging, i);
              setDragging(null);
            }}
            onDragEnd={() => setDragging(null)}
          >
            {names.editing === p.key ? (
              <InlineNameInput
                value={p.label}
                label={`Nouveau nom de l’étape « ${p.label} »`}
                onRename={(label) => onRename?.(p.key, label)}
                onDone={(keyboard) => {
                  if (keyboard) refocus.current = p.key;
                  names.stop();
                }}
              />
            ) : (
            <button
              type="button"
              {...(onRename && { title: RENAME_HINT, onDoubleClick: () => names.start(p.key) })}
              ref={(el) => {
                if (el) buttons.current.set(p.key, el);
                else buttons.current.delete(p.key);
              }}
              className="studio-frise-button"
              // L'étape se prend par son nom : ses cases, dans la même colonne, se glissent pour leur compte.
              draggable
              onDragStart={(e) => {
                setDragging(p.key);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(i));
              }}
              aria-current={p.key === selectedKey ? 'step' : undefined}
              onClick={() => onSelect(p.key)}
              onKeyDown={(e) => onKeyDown(e, p.key)}
            >
              {p.color && <span className="studio-swatch step-swatch" aria-hidden={true} style={{ background: p.color }} />}
              {i + 1}. {p.label}
            </button>
            )}
            {below?.(i)}
          </li>
        ))}
        {end && <li className="studio-map-last">{end}</li>}
      </ol>
      <p className="sr-only" role="status" aria-label={FRISE.announcementLabel}>
        {spoken}
      </p>
    </section>
  );
}
