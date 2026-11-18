/** UI-SOMBRE — réglage « Thème » de l'interface : trois choix, appliqués tout de suite, gardés sur ce poste. */
import { useSyncExternalStore } from 'react';
import { THEME_CHOICES, getThemeChoice, setThemeChoice, subscribeTheme } from './theme';

export function ThemeChoicePanel() {
  const choice = useSyncExternalStore(subscribeTheme, getThemeChoice, getThemeChoice);
  return (
    <fieldset className="form-section theme-choice" data-theme-choice>
      <legend>Thème</legend>
      <div className="checkbox-group">
        {THEME_CHOICES.map((c) => (
          <label key={c.value} className="checkbox">
            <input type="radio" name="ui-theme" value={c.value} checked={choice === c.value} onChange={() => setThemeChoice(c.value)} />
            {c.label}
          </label>
        ))}
      </div>
      <p className="hint muted small">Réglage gardé sur ce poste. « Comme le système » suit le thème de votre ordinateur.</p>
    </fieldset>
  );
}
