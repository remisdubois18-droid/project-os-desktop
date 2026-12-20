/**
 * Réglages du Planning (T8, UC-16) : « Échelle du temps » et « Regrouper par », chacun un groupe de boutons radio natifs. Une entrée
 * inactive reste focalisable (`aria-disabled`, jamais `disabled`) et sa raison est un texte visible relié par `aria-describedby`.
 * Une région `aria-live="polite"` annonce le changement.
 * C1 (audit du 18/12/2026, PIL-07) : les deux groupes sont repliés sous le bouton « Affichage » (`DisplayToggle`, posé sur la ligne du bouton
 * « Filtrer ») ; « Colonne » n'est pas proposé à un projet qui n'a pas de tableau pour ces éléments (`hideColumn`).
 */
import { useId } from 'react';
import type { CardGroupBy } from '../../../../core/domain/card-groups';
import { TIMELINE_SCALES, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { DISPLAY_TOGGLE, GROUP_GROUP, GROUP_LABELS, SCALE_GROUP, SCALE_LABELS, displaySummary } from './timeline-messages';
import './timeline-scale.css';

export interface Choice<T extends string> {
  /** Raison dite à l'écran quand le choix est inactif ; `null` : choix possible. */
  reason: string | null;
  value: T;
}

const GROUPS: readonly CardGroupBy[] = ['none', 'assignee', 'label', 'column'];

function Radios<T extends string>({ name, title, labels, choices, checked, onChange }: { name: string; title: string; labels: Readonly<Record<T, string>>; choices: readonly Choice<T>[]; checked: T; onChange: (v: T) => void }) {
  const base = useId();
  return (
    <div className="timeline-radios" role="radiogroup" aria-label={title} data-testid={`timeline-${name}`}>
      <span className="timeline-radios-title" aria-hidden="true">{title}</span>
      {choices.map((c) => {
        const inactive = c.reason !== null;
        const reasonId = `${base}-${c.value}`;
        return (
          <label key={c.value} className="timeline-radio">
            <input
              type="radio"
              name={`${base}-${name}`}
              checked={checked === c.value}
              aria-disabled={inactive ? 'true' : undefined}
              aria-describedby={inactive ? reasonId : undefined}
              onChange={() => {
                if (!inactive) onChange(c.value);
              }}
            />
            <span>
              {labels[c.value]}
              {inactive && (
                <span id={reasonId} className="timeline-radio-reason">
                  {c.reason}
                </span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export interface TimelineControlsProps {
  scale: TimelineScale;
  groupBy: CardGroupBy;
  /** Raison d'indisponibilité par niveau d'échelle (absente : possible). */
  scaleReasons: Partial<Record<TimelineScale, string>>;
  groupReasons: Partial<Record<CardGroupBy, string>>;
  onScale: (scale: TimelineScale) => void;
  onGroup: (by: CardGroupBy) => void;
  /** Dernière annonce, lue par les lecteurs d'écran. */
  announcement: string;
  /** Réglages dépliés (bouton « Affichage »). */
  open: boolean;
  /** Identifiant du panneau, cité par le bouton (`aria-controls`). */
  panelId: string;
  /** « Colonne » retiré : le projet n'a pas de tableau pour ces éléments. */
  hideColumn: boolean;
}

/** Bouton « Affichage » : dit l'échelle et le regroupement choisis, déplie les réglages. */
export function DisplayToggle({ open, panelId, scale, groupBy, onToggle }: { open: boolean; panelId: string; scale: TimelineScale; groupBy: CardGroupBy; onToggle: () => void }) {
  return (
    <button type="button" className="btn btn-secondary btn-sm timeline-display-toggle" aria-expanded={open} aria-controls={panelId} onClick={onToggle} data-testid="timeline-display-toggle">
      {DISPLAY_TOGGLE}
      <span className="muted"> · {displaySummary(scale, groupBy)}</span>
    </button>
  );
}

export function TimelineControls(p: TimelineControlsProps) {
  const groups = p.hideColumn ? GROUPS.filter((g) => g !== 'column') : GROUPS;
  return (
    // Replié : aucune bande vide (seule la zone d'annonce reste, invisible).
    <div className={p.open ? 'view-toolbar timeline-controls' : 'timeline-controls'} id={p.panelId} data-testid="timeline-controls">
      {p.open && (
        <>
      <Radios
        name="scale"
        title={SCALE_GROUP}
        labels={SCALE_LABELS}
        choices={TIMELINE_SCALES.map((value) => ({ value, reason: p.scaleReasons[value] ?? null }))}
        checked={p.scale}
        onChange={p.onScale}
      />
      <Radios
        name="group"
        title={GROUP_GROUP}
        labels={GROUP_LABELS}
        choices={groups.map((value) => ({ value, reason: p.groupReasons[value] ?? null }))}
        checked={p.groupBy}
        onChange={p.onGroup}
      />
        </>
      )}
      <span className="sr-only" role="status" aria-live="polite" data-testid="timeline-announce">
        {p.announcement}
      </span>
    </div>
  );
}
