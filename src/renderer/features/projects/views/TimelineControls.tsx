/**
 * Réglages du Planning (T8, UC-16) : « Échelle du temps » et « Regrouper par », chacun un groupe de boutons radio natifs. Une entrée
 * inactive reste focalisable (`aria-disabled`, jamais `disabled`) et sa raison est un texte visible relié par `aria-describedby`.
 * Une région `aria-live="polite"` annonce le changement. Les deux groupes sont sous un seul bouton « Affichage », qui dit les choix faits :
 * la frise commence sous une seule ligne d'outils.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { CardGroupBy, TimelineGroupBy } from '../../../../core/domain/card-groups';
import type { PeopleGroupField } from '../../../../core/domain/people-groups';
import { Button } from '../../../components/ui';
import { TIMELINE_SCALES, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { DISPLAY_NAME, GROUP_GROUP, groupLabel, SCALE_GROUP, SCALE_LABELS } from './timeline-messages';
import './timeline-scale.css';

export interface Choice<T extends string> {
  /** Raison dite à l'écran quand le choix est inactif ; `null` : choix possible. */
  reason: string | null;
  value: T;
}

const GROUPS: readonly CardGroupBy[] = ['none', 'assignee', 'label', 'column'];

function Radios<T extends string>({ name, title, labels, choices, checked, onChange }: { name: string; title: string; labels: (value: T) => string; choices: readonly Choice<T>[]; checked: T; onChange: (v: T) => void }) {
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
              {labels(c.value)}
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
  groupBy: TimelineGroupBy;
  /** Champs « Plusieurs personnes » de la vue : un choix de plus chacun (D-613). */
  peopleFields?: readonly PeopleGroupField[];
  /** Raison d'indisponibilité par niveau d'échelle (absente : possible). */
  scaleReasons: Partial<Record<TimelineScale, string>>;
  groupReasons: Partial<Record<CardGroupBy, string>>;
  onScale: (scale: TimelineScale) => void;
  onGroup: (by: TimelineGroupBy) => void;
  /** Dernière annonce, lue par les lecteurs d'écran. */
  announcement: string;
  /** Ouvert d'emblée, pour l'essai de rendu statique. */
  defaultOpen?: boolean;
  /** Aide montrée sous les réglages. */
  children?: ReactNode;
}

export function TimelineControls(p: TimelineControlsProps) {
  const [open, setOpen] = useState(p.defaultOpen === true);
  const root = useRef<HTMLDivElement>(null);
  const panel = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const chosen = [p.scale === 'auto' ? null : SCALE_LABELS[p.scale], p.groupBy === 'none' ? null : groupLabel(p.groupBy, p.peopleFields)].filter(Boolean);
  return (
    <div
      className="timeline-controls"
      data-testid="timeline-controls"
      ref={root}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
        root.current?.querySelector('button')?.focus();
      }}
    >
      <Button size="sm" aria-expanded={open} aria-controls={panel} data-testid="timeline-display" onClick={() => setOpen((v) => !v)}>
        {[DISPLAY_NAME, ...chosen].join(' · ')}
      </Button>
      <div className="timeline-panel" id={panel} hidden={!open}>
        <Radios
          name="scale"
          title={SCALE_GROUP}
          labels={(v) => SCALE_LABELS[v]}
          choices={TIMELINE_SCALES.map((value) => ({ value, reason: p.scaleReasons[value] ?? null }))}
          checked={p.scale}
          onChange={p.onScale}
        />
        <Radios
          name="group"
          title={GROUP_GROUP}
          labels={(v) => groupLabel(v, p.peopleFields)}
          choices={[...GROUPS.map((value): Choice<TimelineGroupBy> => ({ value, reason: p.groupReasons[value] ?? null })), ...(p.peopleFields ?? []).map((f): Choice<TimelineGroupBy> => ({ value: f.key, reason: null }))]}
          checked={p.groupBy}
          onChange={p.onGroup}
        />
        {p.children}
      </div>
      <span className="sr-only" role="status" aria-live="polite" data-testid="timeline-announce">
        {p.announcement}
      </span>
    </div>
  );
}
