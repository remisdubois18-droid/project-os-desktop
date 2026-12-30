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
  if (l.adjusted > 0) parts[0] += ` (dont ${l.adjusted} avec un décalage changé, détail ci-dessous)`;
  if (l.existing > 0) parts.push(n(l.existing, 'déjà présent', 'déjà présents'));
  parts.push(`${n(l.ignored, 'ignoré', 'ignorés')}${l.ignored > 0 ? ' (tâche absente ou non importée, type non géré, dépendance circulaire, ou déjà présent avec un autre type ou un autre décalage)' : ''}`);
  return `${parts.join(', ')}.`;
}

/**
 * D-461 (suite de D-424) : ce que fait la confirmation de l'aperçu quand aucune ligne n'est à écrire. Des liens manquent : l'import
 * les crée seuls (`links`) ; rien du tout : phrase « rien à importer » (`nothing`) et bouton désactivé. `null` dès qu'une ligne est
 * à écrire (texte habituel).
 */
export function linksOnlyConfirm(toWrite: number, links: ImportLinksSummary | undefined): { kind: 'links'; button: string; text: string } | { kind: 'nothing'; text: string } | null {
  if (toWrite > 0) return null;
  const created = links?.created ?? 0;
  if (created > 0) {
    return {
      kind: 'links',
      button: `Créer ${n(created, 'lien', 'liens')}`,
      text: `Toutes les tâches sont déjà à jour : confirmer crée seulement ${created > 1 ? `les ${created} liens qui manquent` : 'le lien qui manque'} entre elles, en une seule opération tracée dans l’historique (annulable avec le lot).`,
    };
  }
  return {
    kind: 'nothing',
    text: links
      ? 'Rien à importer : toutes les lignes sont déjà à jour, ignorées ou en erreur, et aucun lien entre les tâches ne manque dans le projet.'
      : 'Rien à importer : toutes les lignes sont déjà à jour, ignorées ou en erreur.',
  };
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
