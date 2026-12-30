/** Dans la fiche d'un élément à montants, quand le projet gère la TVA (D-1152) : chaque montant en HT, TVA et TTC, et ce que la fiche dit de particulier. */
import { useId, useState } from 'react';
import type { ChangeNotice, Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { roundAmount } from '../../../core/finance/format';
import { isCreditNote } from '../../../core/procurement/credit-notes';
import { bareCurrency, convertedItem, ITEM_VAT, itemVat, moneyPlans, parentsIn, VAT_BASIS_LABELS, VAT_RATE_MAX, vatOf, vatOfItem, type MoneyPlan, type Vat } from '../../../core/vat';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Dialog } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { Button, FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { readNumber } from '../../components/number-text';
import { rateText } from '../../components/vat/text';

interface ItemVatProps {
  projectId: string;
  item: Item;
  items: readonly Item[];
  def: MethodDefinition;
  writable: boolean;
  dirty: boolean;
}

export function ItemVat(p: ItemVatProps) {
  const plan = moneyPlans(p.def).get(p.item.typeKey);
  return plan ? <Block {...p} plan={plan} /> : null;
}

function Block({ projectId, item, items, def, writable, dirty, plan }: ItemVatProps & { plan: MoneyPlan }) {
  const q = useQuery(() => call('projects.get', { id: projectId }), [projectId], (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId));
  const [open, setOpen] = useState(false);
  const vat = q.data ? vatOf(q.data.project.fields) : null;
  const type = findType(def, item.typeKey);
  if (!vat || !type) return null;
  const parentOf = parentsIn(items);
  const x = vatOfItem(def, vat, item, parentOf)!;
  const [net, gross] = [convertedItem(def, vat, item, 'ht', parentOf), convertedItem(def, vat, item, 'ttc', parentOf)];
  const currency = bareCurrency(resolveFinanceConfig(def).config?.budget?.currency ?? '€');
  const rows = [...plan.amounts, ...plan.prices].flatMap((key) => {
    const field = type.fields.find((f) => f.key === key);
    return field && typeof item.fields[key] === 'number' ? [{ key, label: field.label, ht: roundAmount(net.fields[key] as number), ttc: roundAmount(gross.fields[key] as number) }] : [];
  });
  return (
    <section className="item-vat" aria-label="TVA de cette fiche" data-testid="item-vat">
      <p>
        Montants écrits en <strong>{VAT_BASIS_LABELS[x.entered]}</strong>, {x.exact === null ? `TVA à ${rateText(x.rate)}` : `TVA exacte de ${String(x.exact).replace('.', ',')} ${currency}`}.
      </p>
      {x.wrongAmount && <p className="small text-warning">La TVA écrite ne va pas avec le montant : le taux de {rateText(x.rate)} compte à sa place.</p>}
      {rows.length > 0 && (
        <table className="table vat-table" aria-label="Montants de la fiche, HT et TTC">
          <thead>
            <tr>
              <th scope="col">Montant</th>
              <th scope="col" className="finance-num">HT</th>
              <th scope="col" className="finance-num">TVA</th>
              <th scope="col" className="finance-num">TTC</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} data-vat-field={r.key}>
                <th scope="row">{r.label}</th>
                {[r.ht, roundAmount(r.ttc - r.ht), r.ttc].map((n, i) => (
                  <td key={i} className="finance-num">
                    <Money value={n} currency={currency} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {writable && (
        <Button size="sm" disabled={dirty} title={dirty ? 'Attendez que la fiche soit enregistrée.' : undefined} onClick={() => setOpen(true)}>
          Changer la TVA de cette fiche…
        </Button>
      )}
      {open && <ItemVatDialog item={item} vat={vat} plan={plan} parent={plan.parent ? parentOf(String(item.fields[plan.parent] ?? '')) : undefined} mainLabel={type.fields.find((f) => f.key === plan.main)?.label} currency={currency} onClose={() => setOpen(false)} />}
    </section>
  );
}

const text = (v: unknown): string => (typeof v === 'number' ? String(v).replace('.', ',') : '');

function ItemVatDialog({ item, vat, plan, parent, mainLabel, currency, onClose }: { item: Item; vat: Vat; plan: MoneyPlan; parent: Item['fields'] | undefined; mainLabel: string | undefined; currency: string; onClose: () => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [entered, setEntered] = useState(typeof item.fields[ITEM_VAT.entered] === 'string' ? (item.fields[ITEM_VAT.entered] as string) : '');
  const [rate, setRate] = useState(text(item.fields[ITEM_VAT.rate]));
  const [amount, setAmount] = useState(text(item.fields[ITEM_VAT.amount]));
  // Ce que la fiche reprend si elle ne dit rien : sa commande ou son marché, sinon le projet.
  const usual = itemVat(vat, {}, undefined, parent);
  const typedRate = readNumber(rate);
  const rateError = rate.trim() !== '' && (typedRate === null || typedRate < 0 || typedRate > VAT_RATE_MAX) ? `Écrivez un nombre entre 0 et ${VAT_RATE_MAX}.` : undefined;
  const typedAmount = readNumber(amount);
  const fields = { [ITEM_VAT.entered]: entered === '' ? null : entered, [ITEM_VAT.rate]: rateError ? null : typedRate, ...(plan.main ? { [ITEM_VAT.amount]: typedAmount } : {}) };
  const amountError = amount.trim() === '' ? undefined : typedAmount === null ? 'Écrivez un nombre.' : itemVat(vat, { ...item.fields, ...fields }, plan.main, parent).wrongAmount ? 'Cette TVA ne va pas avec le montant de la fiche.' : undefined;
  const save = async () => {
    if (await runner.run(() => call('items.update', { id: item.id, rev: item.rev, fields }), 'TVA de la fiche enregistrée.')) onClose();
  };
  return (
    <Dialog title={`TVA de ${item.ref}`} submit="Enregistrer" ready={!rateError && !amountError} runner={runner} onSubmit={() => void save()} onClose={onClose}>
      <FormField label="Montants écrits en" htmlFor={`${id}-entered`} hint="Les nombres de la fiche restent les mêmes : vous dites ce qu’ils valent.">
        <select id={`${id}-entered`} value={entered} onChange={(e) => setEntered(e.target.value)} data-autofocus="">
          <option value="">Comme d’habitude ({VAT_BASIS_LABELS[usual.entered]})</option>
          <option value="ht">Hors taxes (HT)</option>
          <option value="ttc">Toutes taxes comprises (TTC)</option>
        </select>
      </FormField>
      <FormField label="Taux (%)" htmlFor={`${id}-rate`} error={rateError} hint={`Vide : taux habituel de ${rateText(usual.rate)}.`}>
        <input id={`${id}-rate`} type="text" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
      </FormField>
      {plan.main && (
        <FormField label={`Montant exact de la TVA (${currency}), facultatif`} htmlFor={`${id}-amount`} error={amountError} hint={`Pour une pièce à plusieurs taux. Compte pour « ${mainLabel ?? 'Montant'} », à la place du taux.${isCreditNote(item.fields) ? ' Pour un avoir, elle s’écrit avec le signe moins.' : ''}`}>
          <input id={`${id}-amount`} type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </FormField>
      )}
    </Dialog>
  );
}
