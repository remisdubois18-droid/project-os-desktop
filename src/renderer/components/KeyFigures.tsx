/**
 * Chiffres de tête d'un écran : cinq au plus, un libellé, une valeur, une précision facultative. La couleur double toujours la précision
 * écrite (`warning` : retard ou attention ; `danger` : blocage ou dépassement).
 */
import type { ReactNode } from 'react';
import './key-figures.css';

export interface KeyFigure {
  key: string;
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: 'warning' | 'danger' | undefined;
}

export function KeyFigures({ figures, label, testId }: { figures: readonly KeyFigure[]; label: string; testId: string }) {
  if (figures.length === 0) return null;
  return (
    <ul className="key-figures" aria-label={label} data-figures={testId}>
      {figures.map((f) => (
        <li key={f.key} className={f.tone ? `key-figure-${f.tone}` : undefined} data-figure={f.key}>
          <span className="key-figure-label">{f.label}</span>
          <strong className="key-figure-value">{f.value}</strong>
          {f.note && <span className="key-figure-note">{f.note}</span>}
        </li>
      ))}
    </ul>
  );
}
