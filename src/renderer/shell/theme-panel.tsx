/** UI-SOMBRE — réglage « Thème » de l'interface : trois choix, appliqués tout de suite, gardés sur ce poste. */
import { useSyncExternalStore } from 'react';
import { THEME_CHOICES, getThemeChoice, setThemeChoice, subscribeTheme } from './theme';

export function ThemeChoicePanel() {
  const choice = useSyncExternalStore(subscribeTheme, getThemeChoice, getThemeChoice);
  return (
    <fieldset className="form-section theme-choice" data-theme-choice>
      <legend>Thème</legend>
      <div className="checkbox-group theme-cards">
        {THEME_CHOICES.map((c) => (
          <label key={c.value} className={`checkbox theme-card${choice === c.value ? ' is-chosen' : ''}`}>
            {/* D-375 : aperçu dessiné (décoratif, caché aux lecteurs d'écran) ; le nom lu reste le libellé. */}
            <span className={`theme-preview theme-preview-${c.value}`} aria-hidden="true">
              <span className="theme-preview-side" />
              <span className="theme-preview-main">
                <span className="theme-preview-line" />
                <span className="theme-preview-card" />
              </span>
            </span>
            <span className="theme-card-label">
              <input type="radio" name="ui-theme" value={c.value} checked={choice === c.value} onChange={() => setThemeChoice(c.value)} />
              {c.label}
            </span>
          </label>
        ))}
      </div>
      <p className="hint muted small">Réglage gardé sur ce poste. « Comme le système » suit le thème de votre ordinateur.</p>
    </fieldset>
  );
}
