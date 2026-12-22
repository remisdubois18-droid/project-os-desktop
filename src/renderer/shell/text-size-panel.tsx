/** Réglage « Taille du texte » de la rubrique Apparence (DSA-23) : trois choix, appliqués tout de suite, gardés sur ce poste. */
import { useSyncExternalStore } from 'react';
import { TEXT_SIZES, getTextSize, setTextSize, subscribeTextSize } from './text-size';

export function TextSizePanel() {
  const size = useSyncExternalStore(subscribeTextSize, getTextSize, getTextSize);
  return (
    <fieldset className="form-section theme-choice" data-text-size-choice>
      <legend>Taille du texte</legend>
      <div className="checkbox-group theme-cards">
        {TEXT_SIZES.map((s) => (
          <label key={s.value} className={`checkbox theme-card${size === s.value ? ' is-chosen' : ''}`}>
            <span className="text-size-sample" aria-hidden="true" style={{ fontSize: `${s.px * 1.6}px` }}>
              Aa
            </span>
            <span className="theme-card-label">
              <input type="radio" name="ui-text-size" value={s.value} checked={size === s.value} onChange={() => setTextSize(s.value)} />
              {s.label}
            </span>
          </label>
        ))}
      </div>
      <p className="hint muted small">Réglage gardé sur ce poste. Pour agrandir toute la fenêtre : Ctrl et +, puis Ctrl et 0 pour revenir.</p>
    </fieldset>
  );
}
