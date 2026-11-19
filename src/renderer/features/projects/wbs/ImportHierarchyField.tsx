/**
 * Case « Garder la hiérarchie » de l'assistant d'import (BAO-2, D-259, UC-06) : seulement pour un planning (XML de projet,
 * MPX, `.mpp` lu par le lecteur facultatif, table « Tâches »), **cochée par défaut** : à la première lecture d'un tel
 * fichier, le réglage `keepHierarchy: true` est posé (nouvel aperçu, rien n'est écrit). Décochée : import à plat, comme avant.
 */
import { useEffect } from 'react';
import type { ImportPreview, ImportSettings } from '../../../../core/contracts/api/imports';

export const KEEP_HIERARCHY_LABEL = 'Garder la hiérarchie';
export const KEEP_HIERARCHY_HINT = 'Chaque tâche est rangée sous la tâche du niveau au-dessus (colonne « Niveau hiérarchique ») ; l’aperçu indique « sous la ligne N ».';

/** Vrai pour la table des tâches d'un planning. */
export function offersHierarchy(source: Pick<ImportPreview['source'], 'format' | 'sheet'>): boolean {
  return (source.format === 'mspdi' || source.format === 'mpx') && source.sheet === 'Tâches';
}

export function ImportHierarchyField({ preview, settings, onChange }: { preview: ImportPreview; settings: ImportSettings; onChange: (s: ImportSettings) => void }) {
  const offered = offersHierarchy(preview.source);
  const unset = settings.keepHierarchy === undefined;
  useEffect(() => {
    if (offered && unset) onChange({ ...settings, keepHierarchy: true });
    // Une seule fois par fichier : le réglage posé, l'effet ne repart plus.
  }, [offered, unset]);
  if (!offered) return null;
  return (
    <p className="small">
      <label className="checkbox">
        <input type="checkbox" checked={settings.keepHierarchy !== false} onChange={(e) => onChange({ ...settings, keepHierarchy: e.target.checked })} data-testid="imports-keep-hierarchy" aria-describedby="imports-keep-hierarchy-hint" />
        {KEEP_HIERARCHY_LABEL}
      </label>
      <span className="muted" id="imports-keep-hierarchy-hint">
        {' '}
        {KEEP_HIERARCHY_HINT}
      </span>
    </p>
  );
}
