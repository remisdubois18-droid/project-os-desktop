/**
 * Section « À replanifier » de l'onglet « Temps » (BAO-4, R-d, UC-18) — présentation seule, sans lecture ni écriture : la liste et les
 * propositions viennent de `buildReplan`. Projet non modifiable (`canApply` faux) : **aucun bouton
 * « Appliquer »**, les propositions se lisent et une phrase dit pourquoi. Séparée pour l'essai de rendu (relecture m6).
 * D-1511 : une ligne repliée avec son nombre, la feuille à remplir juste dessous ; un lien « ouvrir « À replanifier » » arrive dépliée.
 */
import { useState } from 'react';
import type { ApiError } from '../../api/client';
import { formatDateFr } from '../../../core/domain/dates';
import { formatAmount } from '../../../core/finance/format';
import { Sign } from '../../components/icons';
import { MoreButton, useSlices } from '../../components/slices';
import { Button, ErrorBanner } from '../../components/ui';
import type { ReplanEntry } from './replan';

export interface ReplanViewProps {
  ids: string;
  /** Vrai : dépliée à l'arrivée (lien venu de « Charge », de « Charge partagée »). */
  startOpen: boolean;
  text: string;
  entries: readonly ReplanEntry[];
  canApply: boolean;
  unit: string;
  /** Jour du serveur. */
  asOf: string;
  busy: boolean;
  errors: ReadonlyMap<string, ApiError>;
  onApply: (e: ReplanEntry, date: string) => void;
  onDismiss: (e: ReplanEntry) => void;
  onOpen: (e: ReplanEntry) => void;
}

export function ReplanView({ ids, startOpen, text, entries, canApply, unit, asOf, busy, errors, onApply, onDismiss, onOpen }: ReplanViewProps) {
  const [open, setOpen] = useState(startOpen);
  const slices = useSlices();
  const shown = slices.limitOf('replan');
  return (
    <section className="timesheets-block timesheets-replan" aria-labelledby={`${ids}-replan`} data-timesheets="a-replanifier">
      <h2 id={`${ids}-replan`}>
        <button type="button" className="disclosure" aria-expanded={open} aria-controls={`${ids}-replan-body`} onClick={() => setOpen((v) => !v)}>
          <Sign kind={open ? 'open' : 'closed'} /> À replanifier ({entries.length})
        </button>
      </h2>
      <div id={`${ids}-replan-body`} hidden={!open}>
        <p role="note" data-timesheets="a-replanifier-phrase">
          {text}
        </p>
        <p className="muted small">
          Leur reste à faire est compté « non planifié » dans la rubrique « Charge ». Les dates proposées sont calculées par Project OS (aucun assistant), à partir
          d’aujourd’hui ({formatDateFr(asOf)}) inclus ; la règle et les nombres employés sont écrits sous chaque proposition. Rien ne change sans votre
          accord.
        </p>
        <ul className="timesheets-replan-list">
          {entries.slice(0, shown).map((e) => {
            const err = errors.get(e.itemId) ?? null;
            return (
              <li key={e.itemId} data-item={e.ref}>
                <p>
                  <button type="button" className="link-button" onClick={() => onOpen(e)}>
                    <span className="ref">{e.ref}</span> {e.title}
                  </button>{' '}
                  — reste {formatAmount(e.remaining)} {unit}, fin prévue le {formatDateFr((e.end ?? e.start)!)}
                </p>
                <ErrorBanner error={err} title="Date non appliquée." />
                {[
                  { key: 'rythme', p: e.pace },
                  { key: 'capacite', p: e.capacity },
                ].map(({ key, p }) => (
                  <div key={key} className="timesheets-replan-proposal" data-proposition={key}>
                    <p className="small">{p.text}</p>
                    {p.date !== null && canApply && e.endKey && (
                      <Button size="sm" disabled={busy} onClick={() => onApply(e, p.date!)} aria-label={`Appliquer cette date (${formatDateFr(p.date)}) à ${e.ref} ${e.title}`}>
                        Appliquer cette date ({formatDateFr(p.date)})
                      </Button>
                    )}
                  </div>
                ))}
                {e.note && <p className="muted small">{e.note}</p>}
                <Button size="sm" disabled={busy} onClick={() => onDismiss(e)} aria-label={`Ne pas appliquer de date à ${e.ref} ${e.title}`}>
                  Ne pas appliquer
                </Button>
              </li>
            );
          })}
          {entries.length > shown && (
            <li>
              <MoreButton what="éléments à replanifier" rest={entries.length - shown} onMore={() => slices.more('replan')} />
            </li>
          )}
        </ul>
        {!canApply && (
          <p className="muted small" role="note" data-timesheets="a-replanifier-lecture">
            Ce projet ne se modifie plus : ces propositions se lisent, elles ne s’appliquent pas.
          </p>
        )}
      </div>
    </section>
  );
}
