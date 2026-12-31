/** Montant avec sa devise ; un tiret sans valeur. */
import { formatMoney } from '../../core/finance/format';

export function Money({ value, currency }: { value: number | null; currency: string }) {
  if (value === null) return <span className="muted">—</span>;
  return (
    <span className={value < 0 ? 'finance-negative' : undefined}>
      {`${formatMoney(value)}\u00a0${currency}`}
    </span>
  );
}
