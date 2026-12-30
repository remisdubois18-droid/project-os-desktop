/**
 * Fenêtres de l'argent à recevoir (D-796) : une somme reçue, une somme demandée ou facturée, des jours à facturer. L'application note ; elle
 * n'encaisse rien et n'envoie aucune facture. Chaque fenêtre garde la ligne lue à son ouverture : une écriture faite entre-temps est signalée.
 */
import { useId, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { isIsoDate } from '../../../core/domain/dates';
import { formatAmount, formatMoney, roundAmount } from '../../../core/finance/format';
import { askMoney, daysBilled, daysToBill, invoiceDays, leftOf, overOf, receiveMoney, type FundingRow, type IncomeConfig, type IncomeOverview, type PaymentRow } from '../../../core/income';
import { call, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Money } from '../../components/money';
import { FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { Dialog, NOT_PASSED } from '../../components/gesture-dialog';
import { NOT_A_NUMBER, readNumber, writtenNumber } from '../../components/number-text';
import type { ProjectContext } from '../types';

/** « 1 250,50 € » → 1250.5, au centime ; vide ou illisible → `null`. */
function readAmount(text: string): number | null {
  const n = readNumber(text);
  return n === null ? null : roundAmount(n);
}

interface Common {
  ctx: ProjectContext;
  config: IncomeConfig;
  currency: string;
  today: string;
  onClose: (saved: boolean) => void;
}

export function ReceiveDialog({ ctx, config, currency, today, row, item, onClose }: Common & { row: PaymentRow; item: Item }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [sum, setSum] = useState(row.remaining !== 0 ? writtenNumber(row.remaining) : '');
  const [date, setDate] = useState(today);
  const [last, setLast] = useState(false);
  const amount = readAmount(sum);
  const left = row.amount === null || amount === null ? null : leftOf(row.amount, row.received + amount);
  // Dit, jamais refusé : un versement plus fort que prévu existe, une faute de frappe aussi (D-1413).
  const over = row.amount === null || amount === null ? 0 : overOf(row.amount, row.received + amount);
  const future = isIsoDate(date) && date > today;
  const dated = config.payments.receivedOnField !== undefined;
  const save = async () => {
    const done = await runner.run(
      () => withBatch((c) => receiveMoney(c, ctx.method.definition, config, item, row, { amount: amount!, date, last: last || left === 0 })),
      (r) => (r.settled ? `${row.ref} est reçue.` : `${row.ref} : somme notée, le reste est toujours attendu.`),
    );
    if (done) onClose(true);
  };
  return (
    <Dialog title={`Somme reçue pour ${row.ref}`} submit="Noter la somme" ready={amount !== null && amount !== 0 && (!dated || (isIsoDate(date) && !future))} runner={runner} onSubmit={() => void save()} onClose={() => onClose(false)}>
      <p>
        <strong>{row.title}</strong>
        {row.amount !== null && (
          <>
            {' '}
            : <Money value={row.amount} currency={currency} />
            {row.received !== 0 && <>, dont {formatMoney(row.received)} déjà reçus</>}
          </>
        )}
      </p>
      <FormField label={`Somme reçue (${currency})`} htmlFor={`${id}-sum`} required error={sum.trim() !== '' && amount === null ? NOT_A_NUMBER : undefined}>
        <input id={`${id}-sum`} inputMode="decimal" value={sum} onChange={(e) => setSum(e.target.value)} data-autofocus="" />
      </FormField>
      {dated && (
        <FormField label="Reçue le" htmlFor={`${id}-date`} required error={future ? NOT_PASSED : undefined}>
          <input id={`${id}-date`} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      )}
      {over > 0 && (
        <p className="income-warn" role="status">
          C’est <Money value={over} currency={currency} /> de plus que le montant attendu. Vérifiez la somme avant de la noter.
        </p>
      )}
      {left !== 0 && (
        <>
          {left !== null && (
            <p role="status">
              Il restera <Money value={left} currency={currency} /> à recevoir.
            </p>
          )}
          <label className="check">
            <input type="checkbox" checked={last} onChange={(e) => setLast(e.target.checked)} /> Rien d’autre ne viendra pour cette ligne
          </label>
        </>
      )}
    </Dialog>
  );
}

/** Champs communs d'une demande ou d'une facture ; chacun n'est là que si la méthode le règle. */
function AskFields({ config, id, value, today, onChange }: { config: IncomeConfig; id: string; value: { date: string; number: string; expected: string }; today: string; onChange: (next: { date: string; number: string; expected: string }) => void }) {
  const p = config.payments;
  return (
    <>
      {p.numberField && (
        <FormField label="Numéro de facture ou de demande" htmlFor={`${id}-number`} hint="Celui de votre logiciel de facturation, s’il y en a un.">
          <input id={`${id}-number`} value={value.number} maxLength={200} onChange={(e) => onChange({ ...value, number: e.target.value })} />
        </FormField>
      )}
      {p.askedField && (
        <FormField label="Demandée le" htmlFor={`${id}-asked`} required error={isIsoDate(value.date) && value.date > today ? 'Ce jour n’est pas encore passé.' : undefined}>
          <input id={`${id}-asked`} type="date" max={today} value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} />
        </FormField>
      )}
      {p.expectedField && (
        <FormField label="Attendue le" htmlFor={`${id}-expected`}>
          <input id={`${id}-expected`} type="date" value={value.expected} onChange={(e) => onChange({ ...value, expected: e.target.value })} />
        </FormField>
      )}
    </>
  );
}
const askReady = (config: IncomeConfig, v: { date: string }, today: string) => !config.payments.askedField || (isIsoDate(v.date) && v.date <= today);

export function AskDialog({ ctx, config, currency, today, row, item, onClose }: Common & { row: PaymentRow; item: Item }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [ask, setAsk] = useState({ date: today, number: row.number ?? '', expected: row.expected ?? '' });
  const save = async () => {
    const done = await runner.run(() => withBatch((c) => askMoney(c, ctx.method.definition, config, item, ask)), `${row.ref} est demandée.`);
    if (done) onClose(true);
  };
  return (
    <Dialog title={`Demander ou facturer ${row.ref}`} submit="Noter la demande" ready={askReady(config, ask, today)} runner={runner} onSubmit={() => void save()} onClose={() => onClose(false)}>
      <p>
        <strong>{row.title}</strong> : <Money value={row.amount} currency={currency} />. L’application note la demande, elle ne l’envoie pas.
      </p>
      <AskFields config={config} id={id} value={ask} today={today} onChange={setAsk} />
    </Dialog>
  );
}

export function InvoiceDaysDialog({ ctx, config, currency, today, overview, row, item, onClose }: Common & { overview: IncomeOverview; row: FundingRow; item: Item }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [ask, setAsk] = useState({ date: today, number: '', expected: '' });
  const [title, setTitle] = useState(`Facture, ${row.title}`.slice(0, 500));
  const [typed, setTyped] = useState<string | null>(null);
  const q = useQuery(() => call('timesheets.summary', { projectId: ctx.project.id }), [ctx.project.id]);
  // Le temps passé ne se propose qu'en jours : aucune conversion d'heures n'est devinée.
  const spent = q.data?.configured && /^j(ours?)?$/i.test(q.data.unit?.trim() ?? '') ? q.data.totals.actual : null;
  const proposed = spent === null ? null : daysToBill(overview, spent);
  const days = typed ?? (proposed ? writtenNumber(proposed) : '');
  const count = readAmount(days);
  const price = row.dayPrice!;
  const save = async () => {
    const made = await runner.run(
      () => withBatch((c) => invoiceDays(c, ctx.method.definition, config, item, { ...ask, title: title.trim(), days: count!, dayPrice: price })),
      (i) => `${i.ref} est ajoutée.`,
    );
    if (made) onClose(true);
  };
  return (
    <Dialog title={`Facturer des jours : ${row.ref}`} submit="Ajouter la facture" ready={count !== null && count > 0 && title.trim() !== '' && askReady(config, ask, today)} runner={runner} onSubmit={() => void save()} onClose={() => onClose(false)}>
      <FormField label="Objet" htmlFor={`${id}-title`} required>
        <input id={`${id}-title`} value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} />
      </FormField>
      <FormField
        label="Jours à facturer"
        htmlFor={`${id}-days`}
        required
        hint={proposed === null ? undefined : `${formatAmount(spent!)} jours passés sur tout le projet, ${formatAmount(daysBilled(overview))} déjà facturés.`}
        error={days.trim() !== '' && count === null ? 'Écrivez un nombre, par exemple 2,5.' : undefined}
      >
        <input id={`${id}-days`} inputMode="decimal" value={days} onChange={(e) => setTyped(e.target.value)} data-autofocus="" />
      </FormField>
      <p role="status">
        {formatAmount(count ?? 0)} × <Money value={price} currency={currency} /> = <strong data-income="invoice-amount"><Money value={roundAmount((count ?? 0) * price)} currency={currency} /></strong>
      </p>
      <AskFields config={config} id={id} value={ask} today={today} onChange={setAsk} />
      <p className="small muted">L’application note la facture dans le projet. Elle ne remplace pas la facture légale, faite dans votre logiciel de facturation.</p>
    </Dialog>
  );
}
