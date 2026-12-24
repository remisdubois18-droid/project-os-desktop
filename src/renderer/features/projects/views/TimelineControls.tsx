/**
 * Réglages du Planning (T8, UC-16) : « Échelle du temps » et « Regrouper par », chacun un groupe de boutons radio natifs. Une entrée
 * inactive reste focalisable (`aria-disabled`, jamais `disabled`) et sa raison est un texte visible relié par `aria-describedby`.
 * Une région `aria-live="polite"` annonce le changement.
 */
import { useId } from 'react';
import type { CardGroupBy, TimelineGroupBy } from '../../../../core/domain/card-groups';
import type { PeopleGroupField } from '../../../../core/domain/people-groups';
import { SmallWindowGroup } from '../../../components/SmallWindowGroup';
import { TIMELINE_SCALES, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { GROUP_GROUP, groupLabel, SCALE_GROUP, SCALE_LABELS } from './timeline-messages';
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
}

export function TimelineControls(p: TimelineControlsProps) {
  return (
    <div className="view-toolbar timeline-controls" data-testid="timeline-controls">
      {/* DSA-02 : en petite fenêtre, les deux réglages se rangent sous un bouton. */}
      <SmallWindowGroup label="Échelle et regroupement" testId="timeline-tools">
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
      </SmallWindowGroup>
      <span className="sr-only" role="status" aria-live="polite" data-testid="timeline-announce">
        {p.announcement}
      </span>
    </div>
  );
}
