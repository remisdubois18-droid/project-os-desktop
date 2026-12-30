/** Comparer une variante au projet et reprendre les changements choisis (D-1050). Un changement que le projet a dépassé n'est pas coché d'avance. */
import { useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { dayNumber, formatDateFr } from '../../../../core/domain/dates';
import { halvesText, type DayHalves } from '../../../../core/domain/day-halves';
import { unheldText, type UnheldLink } from '../../../../core/domain/link-holds';
import { timingLong } from '../../../../core/domain/link-timing';
import type { Span, VariantChange } from '../../../../core/whatif/variant';
import { plural } from '../../../components/text';
import { Button, Modal } from '../../../components/ui';
import './plan-variants.css';

export const COMPARE_NONE = 'Cette variante est pareille au projet : aucune date ni dépendance n’y est changée.';
const STALE = 'Dates changées dans le projet depuis cet essai.';

export const spanText = (s: Span | null, halves?: DayHalves): string =>
  s === null ? 'sans date' : [s.start === s.end ? formatDateFr(s.end) : `${formatDateFr(s.start)} au ${formatDateFr(s.end)}`, halves ? halvesText(halves) || 'journées entières' : ''].filter(Boolean).join(', ');
export const gapText = (from: string | null, to: string | null): string => {
  if (from === null || to === null) return '';
  const n = dayNumber(to) - dayNumber(from);
  return n === 0 ? 'même fin' : `${plural(Math.abs(n), 'jour', 'jours')} plus ${n > 0 ? 'tard' : 'tôt'}`;
};

export interface VariantCompareProps {
  name: string;
  changes: readonly VariantChange[];
  /** Fin du planning, dans le projet et dans la variante. */
  ends: { from: string | null; to: string | null };
  itemOf: (id: string) => Item | undefined;
  /** Dépendances que le projet ne tiendrait plus avec ces seuls changements (D-1237) ; jours de travail non lus : aucune. */
  unheldWith: (chosen: readonly VariantChange[]) => readonly UnheldLink[];
  /** Pourquoi rien ne peut être repris (droits), sinon `null`. */
  refusal: string | null;
  /** Rend la raison d'un refus ; `null` : repris. */
  onAdopt: (changes: VariantChange[]) => Promise<string | null>;
  onClose: () => void;
}

export function VariantCompareDialog({ name, changes, ends, itemOf, unheldWith, refusal, onAdopt, onClose }: VariantCompareProps) {
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(() => new Set(changes.flatMap((c) => (c.kind === 'dates' && c.stale ? [c.key] : []))));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = changes.filter((c) => !unticked.has(c.key));
  const unheld = refusal === null && chosen.length > 0 ? unheldWith(chosen) : [];
  const tick = (key: string, on: boolean) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });
  const adopt = async () => {
    if (busy || chosen.length === 0) return;
    setBusy(true);
    setError('');
    const why = await onAdopt(chosen);
    setBusy(false);
    if (why !== null) setError(`Rien n’a été repris. ${why}`);
  };
  const label = (id: string) => (
    <>
      <span className="ref">{itemOf(id)?.ref ?? 'autre projet'}</span> {itemOf(id)?.title}
    </>
  );
  return (
    <Modal
      wide
      title={`Comparer « ${name} » au projet`}
      onClose={onClose}
      ownQuestion
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          {changes.length > 0 && refusal === null && (
            <Button variant="primary" disabled={busy || chosen.length === 0} onClick={() => void adopt()} data-testid="variant-adopt">
              {chosen.length === 0 ? 'Reprendre dans le projet' : `Reprendre ${plural(chosen.length, 'changement', 'changements')} dans le projet`}
            </Button>
          )}
        </>
      }
    >
      <p data-testid="variant-ends">
        <strong>
          Fin du planning : {ends.to ? formatDateFr(ends.to) : 'sans date'} dans la variante, {ends.from ? formatDateFr(ends.from) : 'sans date'} dans le projet
          {ends.from && ends.to ? ` (${gapText(ends.from, ends.to)})` : ''}.
        </strong>
      </p>
      {changes.length === 0 && <p>{COMPARE_NONE}</p>}
      {refusal !== null && changes.length > 0 && <p className="muted small">{refusal}</p>}
      {error && (
        <p className="field-error" role="alert" data-testid="variant-adopt-error">
          {error}
        </p>
      )}
      <div role="status" data-testid="variant-unheld">
        {unheld.length > 0 && (
          <p className="field-error">
            {unheld.length > 1 ? `Avec ce choix, ${unheld.length} dépendances ne seraient plus tenues dans le projet :` : 'Avec ce choix, une dépendance ne serait plus tenue dans le projet :'}{' '}
            {unheldText(unheld, (id) => itemOf(id)?.ref ?? 'un autre projet')}
          </p>
        )}
      </div>
      {changes.length > 0 && (
        <table className="table variant-compare" aria-label="Changements de la variante" data-testid="variant-compare">
          <thead>
            <tr>
              <th scope="col">
                <input type="checkbox" aria-label="Tout choisir" checked={unticked.size === 0} disabled={refusal !== null} onChange={(e) => setUnticked(e.target.checked ? new Set() : new Set(changes.map((c) => c.key)))} />
              </th>
              <th scope="col">Changement</th>
              <th scope="col">Dans le projet</th>
              <th scope="col">Dans la variante</th>
              <th scope="col">Écart</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((c) => (
              <tr key={c.key} data-change={c.kind}>
                <td>
                  <input type="checkbox" aria-label={`Reprendre ${itemOf(c.kind === 'dates' ? c.itemId : c.succ)?.ref ?? ''}`} checked={!unticked.has(c.key)} disabled={refusal !== null} onChange={(e) => tick(c.key, e.target.checked)} />
                </td>
                {c.kind === 'dates' ? (
                  <>
                    <td>
                      {label(c.itemId)}
                      {c.stale && <div className="muted small">{STALE}</div>}
                    </td>
                    <td>{spanText(c.from, c.halves?.before)}</td>
                    <td>{spanText(c.to, c.halves?.after)}</td>
                    <td>{gapText(c.from?.end ?? null, c.to?.end ?? null)}</td>
                  </>
                ) : (
                  <>
                    <td>
                      {label(c.succ)} <span className="muted">attend</span> {label(c.pred)}
                    </td>
                    <td>{c.kind === 'link-added' ? 'aucune dépendance' : timingLong(c.from.type, c.from.lag)}</td>
                    <td>{c.kind === 'link-removed' ? 'dépendance retirée' : timingLong(c.to.type, c.to.lag)}</td>
                    <td />
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
