/**
 * Case « Reprendre l'avancement et la référence » de l'assistant d'import (D-337, suite de D-333 ; UC-06, UC-16, UC-19) : seulement pour la table des
 * tâches d'un planning (comme « Garder la hiérarchie »), **cochée par défaut** : à la première lecture d'un tel fichier, le réglage `keepProgress: true`
 * est posé (nouvel aperçu, rien n'est écrit). Décochée : ni l'avancement ni la référence ne sont repris, comme avant.
 */
import { useEffect } from 'react';
import type { ImportPreview, ImportSettings } from '../../../../core/contracts/api/imports';
import { offersHierarchy } from './ImportHierarchyField';

export const KEEP_PROGRESS_LABEL = 'Reprendre l’avancement, les dates imposées et la référence';
export const KEEP_PROGRESS_HINT =
  'Pourcentage achevé, début et fin réels de chaque tâche (une tâche récapitulative calcule le sien) ; les dates de référence du fichier deviennent une nouvelle référence du projet.';

/** Phrase de l'aperçu : lignes qui portent des dates de référence. */
export function referenceRowsText(n: number): string {
  return `Les dates de référence de ${n} ${n > 1 ? 'tâches' : 'tâche'} seront enregistrées comme nouvelle référence du projet (sauf si la plus récente a déjà ces dates).`;
}

/** Avancement d'une ligne, en mots : « 40 %, début réel 2026-01-12 ». */
export function rowProgressText(p: NonNullable<ImportPreview['rows'][number]['progress']>): string {
  return [`${p.percentComplete} %`, p.actualStart ? `début réel ${p.actualStart}` : null, p.actualEnd ? `fin réelle ${p.actualEnd}` : null].filter(Boolean).join(', ');
}

export function ImportProgressField({ preview, settings, onChange }: { preview: ImportPreview; settings: ImportSettings; onChange: (s: ImportSettings) => void }) {
  const offered = offersHierarchy(preview.source);
  const unset = settings.keepProgress === undefined;
  useEffect(() => {
    // Posé avec « Garder la hiérarchie » s'il ne l'est pas encore : les deux cases s'initialisent au même rendu à partir des mêmes réglages, et ce
    // second effet (rendu après la case de la hiérarchie) ne doit pas effacer le réglage que la première vient de poser.
    if (offered && unset) onChange({ ...settings, ...(settings.keepHierarchy === undefined ? { keepHierarchy: true } : {}), keepProgress: true });
    // Une seule fois par fichier : le réglage posé, l'effet ne repart plus.
  }, [offered, unset]);
  if (!offered) return null;
  return (
    <p className="small">
      <label className="checkbox">
        <input type="checkbox" checked={settings.keepProgress !== false} onChange={(e) => onChange({ ...settings, keepProgress: e.target.checked })} data-testid="imports-keep-progress" aria-describedby="imports-keep-progress-hint" />
        {KEEP_PROGRESS_LABEL}
      </label>
      <span className="muted" id="imports-keep-progress-hint">
        {' '}
        {KEEP_PROGRESS_HINT}
      </span>
    </p>
  );
}
