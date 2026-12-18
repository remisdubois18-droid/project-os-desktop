/**
 * Case « Recréer les liens entre les tâches » de l'assistant d'import et bilan des liens (D-424, constat DATA-N08 ; UC-06, UC-16) : seulement pour
 * la table des tâches d'un planning (comme « Garder la hiérarchie »), **cochée par défaut** : à la première lecture d'un tel fichier, le réglage
 * `keepLinks: true` est posé (nouvel aperçu, rien n'est écrit). Décochée : aucun lien n'est créé, comme avant.
 */
import { useEffect, useRef, useState } from 'react';
import type { ImportLinksSummary, ImportPreview, ImportSettings } from '../../../../core/contracts/api/imports';
import { offersHierarchy } from './ImportHierarchyField';

export const KEEP_LINKS_LABEL = 'Recréer les liens entre les tâches';
export const KEEP_LINKS_HINT = 'Prédécesseurs du fichier (fin → début, début → début, fin → fin, début → fin, avec leur décalage), créés en même temps que les tâches.';

const n = (k: number, one: string, many: string) => `${k} ${k > 1 ? many : one}`;

/** « 3 liens seront créés, 1 ignoré (tâche absente ou type non géré) » ; `done` : « 3 liens créés… ». */
export function linksSummaryText(l: ImportLinksSummary, done: boolean): string {
  const created = done ? n(l.created, 'lien créé', 'liens créés') : `${n(l.created, 'lien', 'liens')} ${l.created > 1 ? 'seront créés' : 'sera créé'}`;
  const parts = [created];
  if (l.adjusted > 0) parts[0] += ` (dont ${l.adjusted} avec un décalage arrondi ou non repris)`;
  if (l.existing > 0) parts.push(n(l.existing, 'déjà présent', 'déjà présents'));
  parts.push(`${n(l.ignored, 'ignoré', 'ignorés')}${l.ignored > 0 ? ' (tâche absente ou non importée, type non géré, dépendance circulaire, ou déjà présent avec un autre type ou un autre décalage)' : ''}`);
  return `${parts.join(', ')}.`;
}

/** Bilan des liens avec le détail repliable des liens écartés ou ajustés. */
export function ImportLinksSummaryView({ links, done }: { links: ImportLinksSummary; done: boolean }) {
  const [open, setOpen] = useState(false);
  // Aucun lien compté (MPX sans colonne de prédécesseurs…) : la phrase qui dit pourquoi est montrée telle quelle, pas repliée.
  const none = links.created + links.existing + links.ignored + links.adjusted === 0;
  return (
    <div className="small" data-testid="imports-links-summary">
      <p>{linksSummaryText(links, done)}</p>
      {none && links.details.map((d, i) => <p key={i}>{d}</p>)}
      {!none && links.details.length > 0 && (
        <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
          <summary>Voir le détail des liens ignorés ou ajustés</summary>
          <ul>
            {links.details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function ImportLinksField({ preview, settings, onChange }: { preview: ImportPreview; settings: ImportSettings; onChange: (s: ImportSettings) => void }) {
  const offered = offersHierarchy(preview.source);
  const unset = settings.keepLinks === undefined;
  // Réglages et rappel lus au moment de l'effet, sans le relancer à chaque rendu.
  const latest = useRef({ settings, onChange });
  latest.current = { settings, onChange };
  useEffect(() => {
    const { settings, onChange } = latest.current;
    // Rendu après les cases de la hiérarchie et de l'avancement, au même rendu et à partir des mêmes réglages : ce dernier effet pose aussi leurs
    // valeurs par défaut s'ils ne le sont pas encore, pour ne pas effacer ce que les effets précédents viennent de poser.
    if (offered && unset) {
      onChange({
        ...settings,
        ...(settings.keepHierarchy === undefined ? { keepHierarchy: true } : {}),
        ...(settings.keepProgress === undefined ? { keepProgress: true } : {}),
        keepLinks: true,
      });
    }
    // Une seule fois par fichier : le réglage posé, l'effet ne repart plus.
  }, [offered, unset]);
  if (!offered) return null;
  return (
    <p className="small">
      <label className="checkbox">
        <input type="checkbox" checked={settings.keepLinks !== false} onChange={(e) => onChange({ ...settings, keepLinks: e.target.checked })} data-testid="imports-keep-links" aria-describedby="imports-keep-links-hint" />
        {KEEP_LINKS_LABEL}
      </label>
      <span className="muted" id="imports-keep-links-hint">
        {' '}
        {KEEP_LINKS_HINT}
      </span>
    </p>
  );
}
