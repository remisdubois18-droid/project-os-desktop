/** Niveau d'un risque, le même dans le projet et dans tous les projets (D-638). */
import type { CSSProperties } from 'react';
import type { RiskLevelRef } from '../../core/contracts/api/risks';
import './risk-level.css';

export function levelStyle(level: RiskLevelRef | null): CSSProperties | undefined {
  return level?.color ? ({ '--risks-level-color': level.color } as CSSProperties) : undefined;
}

/** Niveau : pastille de couleur (décorative) + libellé toujours écrit. */
export function LevelTag({ level }: { level: RiskLevelRef | null | undefined }) {
  if (!level) return <span className="muted small">Non classé</span>;
  return (
    <span className="risks-level" data-level={level.key} style={levelStyle(level)}>
      <span className="risks-swatch" aria-hidden="true" />
      {level.label}
    </span>
  );
}
