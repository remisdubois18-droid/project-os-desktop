/**
 * « Toutes les rubriques » (chantier U, lot U3 ; R-51) : chaque rubrique de l'application, même absente du menu, avec
 * sa raison (retirée par la personne, ou droit refusé, refus expliqué) ; recherche ; « Ouvrir » toujours possible (le
 * noyau contrôle les droits) ; remettre une rubrique dans le menu. Rien n'est retiré de l'application.
 */
import { useState } from 'react';
import { foldText } from '../../../core/domain/text';
import type { AvailableEntry, ResolvedMenu } from '../../../core/ui/resolve';
import { Button } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { MenuRights } from './rights';
import type { Preferences } from './usePreferences';

export function AllSectionsPage({ entries, menu, rights, prefs, onOpen }: { entries: AvailableEntry[]; menu: ResolvedMenu; rights: MenuRights; prefs: Preferences; onOpen: (key: string) => void }) {
  const [query, setQuery] = useState('');
  const toast = useToast();
  const out = new Map(menu.outOfMenu.map((e) => [e.key, e.reason]));
  const groupOf = new Map(menu.groups.flatMap((g) => g.entries.map((e) => [e.key, g.label] as const)));
  const q = foldText(query.trim());
  const shown = entries.filter((e) => !q || foldText(e.label).includes(q)).sort((a, b) => a.label.localeCompare(b.label, 'fr'));

  const putBack = async (key: string, reason: 'hidden' | 'denied') => {
    const layout = prefs.menu;
    const next =
      reason === 'hidden'
        ? { ...layout, hidden: layout.hidden.filter((k) => k !== key) }
        : { ...layout, shownDespiteDenied: [...new Set([...layout.shownDespiteDenied, key])] };
    try {
      await prefs.save('menu', next);
      toast.success('Rubrique remise dans votre menu');
    } catch (e) {
      toast.error('Impossible de modifier votre menu', [String((e as Error).message)]);
    }
  };

  return (
    <div className="page all-sections">
      <header className="page-header">
        <div>
          <h1>Toutes les rubriques</h1>
          <p className="muted">Toutes les rubriques de l’application sont ici, même celles qui ne sont pas dans votre menu. Celles qui sont rangées sous « Plus » restent accessibles : rien n’est retiré.</p>
        </div>
      </header>
      <div className="view-toolbar">
        <label className="sr-only" htmlFor="all-sections-search">
          Rechercher une rubrique
        </label>
        <input id="all-sections-search" type="search" placeholder="Rechercher une rubrique" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ul className="all-sections-list" data-testid="all-sections">
        {shown.map((e) => {
          const reason = out.get(e.key);
          const denied = reason === 'denied' ? rights.deniedLabel(e.key) : null;
          return (
            <li key={e.key} className="all-sections-row" data-section={e.key}>
              <div>
                <strong>{e.label}</strong>
                <div className="small muted">
                  {reason === 'hidden' && 'Retirée de votre menu.'}
                  {reason === 'denied' &&
                    `Vous n’avez pas le droit d’utiliser cette rubrique${denied ? ` (« ${denied} »)` : ''}. Demandez-le à un administrateur de l’espace.`}
                  {!reason && groupOf.has(e.key) && `Dans votre menu : ${groupOf.get(e.key)}.`}
                </div>
              </div>
              <div className="all-sections-actions">
                <Button size="sm" onClick={() => onOpen(e.key)}>
                  Ouvrir
                </Button>
                {reason && (
                  <Button size="sm" variant="ghost" disabled={!prefs.canSave} title={prefs.cannotSaveReason ?? undefined} onClick={() => void putBack(e.key, reason)}>
                    {reason === 'hidden' ? 'Remettre dans mon menu' : 'L’afficher quand même dans mon menu'}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
