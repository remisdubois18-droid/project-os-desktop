/**
 * Aide › « Comment faire… » (audit du 21/12/2026, NOV-02) : les quinze fiches des tâches de base (`core/ui/how-to.ts`), chacune
 * repliable, avec « Y aller » quand elle a un écran. La fiche demandée (recherche, rubrique d'où l'on vient) est ouverte et
 * mise sous les yeux ; les autres restent repliées.
 */
import { useEffect, useRef } from 'react';
import { HOW_TO, type HowTo } from '../../../core/ui/how-to';
import { Button } from '../../components/ui';
import { routeOf } from '../../shell/menu/model';
import { useNavigation } from '../../shell/navigation';

/** Fiche à montrer d'emblée quand on ouvre l'Aide depuis la rubrique `fromKey`. */
export function howToFor(fromKey: string | null | undefined): HowTo | undefined {
  return fromKey ? HOW_TO.find((t) => t.from?.includes(fromKey)) : undefined;
}

/**
 * `topic` : fiche ouverte d'emblée. `request` : numéro de la demande venue de la recherche (0 : aucune) ; à chaque nouvelle
 * demande, la fiche est rouverte (même repliée entre-temps) et reçoit le curseur. Ouverte depuis une rubrique, elle est seulement
 * dépliée : le curseur reste où il est.
 */
export function HowToHelp({ topic, request = 0 }: { topic: string | null; request?: number }) {
  const nav = useNavigation();
  const shown = useRef<HTMLDetailsElement | null>(null);
  useEffect(() => {
    if (!topic || request === 0 || !shown.current) return;
    shown.current.scrollIntoView?.({ block: 'nearest' });
    shown.current.querySelector<HTMLElement>('summary')?.focus();
  }, [topic, request]);
  return (
    <section className="help-how-to" data-testid="help-how-to">
      <p className="muted small">Les tâches de base, pas à pas. Cliquez sur une question pour voir la réponse.</p>
      <div className="how-to-list">
        {HOW_TO.map((t) => (
          <details
            key={t.id === topic ? `${t.id}-${request}` : t.id}
            className="how-to"
            data-how-to={t.id}
            open={t.id === topic || undefined}
            ref={t.id === topic ? shown : undefined}
          >
            <summary>{t.title}</summary>
            <ol>
              {t.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            {t.entry && (
              <Button size="sm" variant="secondary" aria-label={`Y aller : ${t.title}`} onClick={() => nav.navigate(routeOf(t.entry!))}>
                Y aller
              </Button>
            )}
          </details>
        ))}
      </div>
    </section>
  );
}
