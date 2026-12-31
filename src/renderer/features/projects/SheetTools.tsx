/** Haut de la fiche (D-1385) : passer à la fiche précédente ou suivante de l'écran, et choisir où la fiche se pose. */
import { useEffect } from 'react';
import { Sign } from '../../components/icons';
import { Button } from '../../components/ui';
import { setLook, useLook } from '../../shell/looks';
import type { SheetSteps } from './sheet-order';
import './sheet-tools.css';

export function SheetTools({ steps, placeable }: { steps: SheetSteps | null | undefined; placeable: boolean }) {
  const aside = useLook('item') === 'side';
  if (!steps && !placeable) return null;
  const where = aside ? 'Mettre la fiche au centre' : 'Mettre la fiche à côté de la page';
  return (
    <div className="sheet-tools">
      {steps && (
        <div className="sheet-steps" role="group" aria-label="Autres fiches de l’écran">
          <Button size="sm" variant="ghost" aria-label="Fiche précédente" title="Fiche précédente (Alt + Page précédente)" atEdge={!steps.previous} onClick={() => steps.previous?.()}>
            <Sign kind="up" />
          </Button>
          <Button size="sm" variant="ghost" aria-label="Fiche suivante" title="Fiche suivante (Alt + Page suivante)" atEdge={!steps.next} onClick={() => steps.next?.()}>
            <Sign kind="down" />
          </Button>
          <span className="muted small" data-testid="sheet-rank">
            <span aria-hidden="true">
              {steps.at} / {steps.of}
            </span>
            <span className="sr-only">
              Fiche {steps.at} sur {steps.of}
            </span>
          </span>
        </div>
      )}
      {placeable && (
        <Button size="sm" variant="ghost" className="sheet-place" aria-label={where} title={where} onClick={() => setLook('item', aside ? 'center' : 'side')}>
          <Sign kind={aside ? 'centered' : 'aside'} />
        </Button>
      )}
    </div>
  );
}

/** Lignes et cartes de cet élément, là où la page les montre. */
const placesOf = (id: string, ref: string | undefined): string => `[data-project-panel] :is([data-item-id="${CSS.escape(id)}"]${ref ? `, [data-item-ref="${CSS.escape(ref)}"]` : ''})`;
/** Ce qui ouvre la fiche dans une ligne ou une carte ; sert aussi au retour vers « Toutes les tâches ». */
export const OPENERS = ':is(.kanban-card-open, .calendar-chip, .calendar-list button, .link-button)';

/**
 * Où rendre le clavier quand la fiche se ferme (D-1518). Après « Fiche suivante », il va à la ligne de la fiche affichée, pas à celle d'où l'on
 * était parti. `null` : la fiche vient de sa propre ligne, ou d'ailleurs que d'une ligne.
 */
export function shownPlace(from: Element | null, id: string, ref: string | undefined): HTMLElement | null {
  const start = from?.closest('[data-item-id], [data-item-ref]');
  if (!start || start.matches(placesOf(id, ref))) return null;
  return document.querySelector<HTMLElement>(`${placesOf(id, ref)} ${OPENERS}`);
}

/** Marque, dans la page, les lignes et les cartes de la fiche posée à côté. L'attribut n'est pas à React : il est remis sur ce que la page redessine. */
export function useOpenMark(ref: string | undefined, id: string | null, aside: boolean): void {
  useEffect(() => {
    if (!aside || !id) return;
    let frame = 0;
    const mark = () => {
      frame = 0;
      for (const el of document.querySelectorAll<HTMLElement>(`${placesOf(id, ref)}:not([data-sheet-open])`)) el.dataset.sheetOpen = '';
    };
    mark();
    const seen = new MutationObserver(() => {
      frame ||= requestAnimationFrame(mark);
    });
    seen.observe(document.querySelector('main') ?? document.body, { childList: true, subtree: true });
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      for (const el of document.querySelectorAll<HTMLElement>('[data-sheet-open]')) delete el.dataset.sheetOpen;
    };
  }, [ref, id, aside]);
}
