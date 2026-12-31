/**
 * Lire une facture électronique (D-1330 à D-1332) : la personne choisit le PDF reçu, relit ce qu'il contient, complète ce qui manque, puis ajoute la
 * facture ou l'avoir (D-1215). Rien n'est enregistré avant ce dernier geste ; le fichier est joint à la facture créée.
 */
import { useId, useState, type ReactNode } from 'react';
import type { EInvoice, ProcurementConfig, ProcurementSummary } from '../../../core/contracts/api/procurement';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import { formatDateFr } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { acceptedNumber, addCreditNote, eInvoiceBasis, eInvoiceCredit, eInvoiceDeposit, eInvoiceFields, eInvoiceOddDue, eInvoiceTitle, guessEInvoice, sameCurrency } from '../../../core/procurement';
import { supplierKey } from '../../../core/suppliers';
import { bareCurrency, vatOf, type VatBasis } from '../../../core/vat';
import { call, withBatch } from '../../api/client';
import { Dialog } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { rateText } from '../../components/vat/text';
import type { ProjectContext } from '../types';

interface Props {
  ctx: ProjectContext;
  s: ProcurementSummary;
  config: ProcurementConfig;
  typeKey: string;
}
interface Read {
  invoice: EInvoice;
  sourcePath: string;
  cards: SupplierCard[];
}

export function ReadInvoiceButton(p: Props) {
  const runner = useRunner({ once: true });
  const [read, setRead] = useState<Read | null>(null);
  const choose = () =>
    runner.run(async () => {
      const sourcePath = await call('shell.chooseFile', { title: 'Choisir la facture reçue', filters: [{ name: 'Facture électronique', extensions: ['pdf', 'xml'] }] });
      if (!sourcePath) return;
      const [invoice, { suppliers }] = await Promise.all([call('procurement.readInvoice', { sourcePath }), call('suppliers.list', {})]);
      setRead({ invoice, sourcePath, cards: suppliers });
    });
  return (
    <>
      <Button disabled={runner.busy} onClick={() => void choose()}>
        Lire une facture électronique…
      </Button>
      <ErrorBanner error={runner.error} title="Cette facture n’a pas été lue." />
      {read && <ReadInvoiceDialog {...p} {...read} onClose={() => setRead(null)} />}
    </>
  );
}

const NEW = '+';

function Pick({ label, value, onChange, empty, options, hint, children }: { label: string; value: string; onChange: (v: string) => void; empty: string; options: readonly { id: string; label: string }[]; hint?: string | undefined; children?: ReactNode }) {
  const id = useId();
  return (
    <FormField label={label} htmlFor={id} hint={hint}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {children}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}

function ReadInvoiceDialog({ ctx, s, config, typeKey, invoice: inv, sourcePath, cards, onClose }: Props & Read & { onClose: () => void }) {
  const id = useId();
  const def = ctx.method.definition;
  const cfg = config.pieces!.find((c) => c.typeKey === typeKey)!;
  const type = findType(def, typeKey)!;
  const runner = useRunner({ once: true });
  const toast = useToast();
  const vat = vatOf(ctx.project.fields);
  const [guess] = useState(() => guessEInvoice(def, s, ctx.items, cards, inv));
  const fieldOf = (key: string | undefined) => type.fields.find((f) => f.key === key);
  const named = (key: string | undefined) => {
    const target = fieldOf(key)?.refType;
    return target ? ctx.items.filter((i) => i.typeKey === target && !i.deletedAt).map((i) => ({ id: i.id, label: `${i.ref} ${i.title}` })) : [];
  };
  /** Seulement ce que la liste de ce champ montre : une valeur gardée sans être visible serait refusée sans que la personne voie pourquoi. */
  const listed = (key: string | undefined, wanted: string | null | undefined): string => named(key).find((o) => o.id === wanted)?.id ?? '';
  const pieceOf = (pieceId: string) => s.pieces.find((p) => p.id === pieceId);

  const supplierField = fieldOf(cfg.supplierField);
  const supplierType = supplierField?.type === 'reference' ? supplierField.refType! : null;
  const mayAdd = inv.seller !== null && supplierType !== null && itemWritable(ctx.project, def, supplierType);
  const [supplier, setSupplier] = useState(listed(cfg.supplierField, guess.supplierId) || (mayAdd && !guess.supplierKnown ? NEW : ''));
  const [original, setOriginal] = useState(guess.originalId ?? '');
  const [order, setOrder] = useState(listed(cfg.orderField, guess.orderId));
  // Sans choix de la personne, le marché et la ligne du budget suivent la commande ; à défaut, le marché cité par le fichier.
  const [contract, setContract] = useState<string | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const contractId = contract ?? (listed(cfg.contractField, pieceOf(order)?.contractId) || listed(cfg.contractField, guess.contractId));
  const lineId = line ?? listed(cfg.budgetLineField, pieceOf(order)?.budgetLineId);
  const [chosen, setChosen] = useState<VatBasis>(/\sHT$/u.test(s.currency) ? 'ht' : 'ttc');
  // L'acompte à déduire est celui d'une autre facture du projet ; sinon le budget perdrait cette somme.
  const [deposit, setDeposit] = useState(false);
  const [again, setAgain] = useState(false);

  const amounts = sameCurrency(inv.currency, s.currency);
  const paid = cfg.depositField ? eInvoiceDeposit(inv) : 0;
  const shown = amounts ? bareCurrency(s.currency) : inv.currency;
  const orderSupplier = pieceOf(order)?.supplier ?? null;
  const supplierName = supplier === NEW ? inv.seller : (s.suppliers.find((x) => x.id === supplier)?.title ?? null);
  const credit = inv.kind === 'credit';
  /** L'avoir reprend le fournisseur, la commande, le marché et la ligne du budget de sa facture : rien d'autre à choisir. */
  const follows = credit && original !== '';
  const double = guess.double;
  /** Le fournisseur choisi compte autant que celui du fichier : le projet peut l'appeler autrement. */
  const twice = double !== null && (double.same || (supplierName !== null && supplierKey(double.supplier ?? '') === supplierKey(supplierName)));
  const ready = (!twice || again) && (!credit || (amounts && inv.gross > 0));

  const save = async () => {
    let attached = true;
    const made = await runner.run(
      async () => {
        const x = await withBatch(async (c) => {
          const added = follows ? '' : supplier === NEW ? (await c('items.create', { projectId: ctx.project.id, typeKey: supplierType!, title: inv.seller! })).id : supplier;
          const choice = {
            supplier: follows ? null : supplierField?.type === 'text' ? inv.seller : added || null,
            orderId: follows ? null : order || null,
            contractId: follows ? null : contractId || null,
            budgetLineId: follows ? null : lineId || null,
            basis: chosen,
          };
          if (credit) return addCreditNote(c, ctx.project.id, cfg, ctx.items.find((i) => i.id === original) ?? null, eInvoiceCredit(def, cfg, vat, inv, choice), vat);
          const written = { typeKey, title: eInvoiceTitle(inv), fields: eInvoiceFields(def, cfg, vat, inv, { ...choice, amounts, deposit }) };
          // « L'ajouter quand même » : la personne a vu l'autre facture, l'alerte du doublon ne la lui redit pas.
          return c('items.create', { projectId: ctx.project.id, ...written, fields: { ...written.fields, ...(twice ? acceptedNumber(def, written) : {}) } });
        });
        // Le fichier se joint à la facture une fois créée, sans rendre la main : s'il ne se copie pas, la facture reste et la personne le sait.
        await call('cardfile.add', { itemId: x.id, sourcePath }).catch(() => {
          attached = false;
        });
        return x;
      },
      (x) => (credit ? `Avoir ${x.ref} ajouté. Il vient en moins dans les achats et le budget.` : `${x.ref} ajoutée. Vérifiez-la, puis donnez son « bon à payer ».`),
    );
    if (!made) return;
    if (!attached) toast.error(`Le fichier n’a pas été joint à ${made.ref}. Ajoutez-le depuis sa fiche.`);
    onClose();
  };

  return (
    <Dialog title={eInvoiceTitle(inv)} submit={credit ? 'Ajouter l’avoir' : 'Ajouter la facture'} ready={ready} runner={runner} onSubmit={() => void save()} onClose={onClose}>
      <p>Voici ce que dit le fichier. Comparez avec le PDF, puis ajoutez {credit ? 'l’avoir' : 'la facture'}.</p>
      <table className="table" aria-label="Ce que dit la facture" data-testid="e-invoice">
        <tbody>
          <Line label="Fournisseur">
            {inv.seller ?? '—'}
            {inv.sellerId && <span className="muted"> ({inv.sellerId})</span>}
          </Line>
          <Line label="Client">{inv.buyer ?? '—'}</Line>
          <Line label="Date">{inv.date ? formatDateFr(inv.date) : '—'}</Line>
          <Line label="Échéance">{inv.due ? formatDateFr(inv.due) : 'Absente du fichier'}</Line>
          <Line label="Montant HT">
            <Money value={inv.net} currency={shown} />
          </Line>
          <Line label={`TVA${inv.rates.length > 0 ? ` (${inv.rates.map(rateText).join(', ')})` : ''}`}>
            <Money value={inv.tax} currency={shown} />
          </Line>
          <Line label="Montant TTC">
            <strong>
              <Money value={inv.gross} currency={shown} />
            </strong>
          </Line>
          {inv.prepaid > 0 && (
            <Line label="Déjà versé">
              <Money value={inv.prepaid} currency={shown} />
            </Line>
          )}
          {!credit && inv.toPay !== inv.gross && (
            <Line label="Reste à payer">
              <Money value={inv.toPay} currency={shown} />
            </Line>
          )}
        </tbody>
      </table>
      {credit && (
        <>
          <p>
            <strong>C’est un avoir</strong>
            {inv.previous && ` sur la facture ${inv.previous}`} : de l’argent que le fournisseur vous rend. Il vient en moins dans les achats et le budget.
          </p>
          <Pick
            label="Facture concernée"
            value={original}
            onChange={setOriginal}
            empty="Aucune"
            options={s.pieces.filter((p) => p.kind === 'invoice' && !p.credit && !p.excluded).map((p) => ({ id: p.id, label: `${p.ref} ${p.title}` }))}
            hint={follows ? 'L’avoir reprend son fournisseur, sa commande, son marché et sa ligne de budget.' : undefined}
          />
        </>
      )}
      {inv.kind === 'corrected' && <p className="text-warning">Cette facture en remplace une autre{inv.previous && `, la ${inv.previous}`}. Annulez l’ancienne si elle est dans le projet.</p>}
      {!inv.coherent && <p className="text-warning">Le HT et la TVA ne font pas le TTC. Voyez avec le fournisseur{credit ? '' : ' avant de payer'}.</p>}
      {!amounts && (
        <p className="text-warning">
          {credit ? 'Cet avoir' : 'Cette facture'} est en {inv.currency}, le projet compte en {bareCurrency(s.currency)}. {credit ? 'Convertissez la somme, puis passez par « Ajouter un avoir… » sur la facture.' : 'Son montant ne sera pas rempli : écrivez-le dans la fiche.'}
        </p>
      )}
      {credit && inv.gross <= 0 && <p className="text-warning">Cet avoir est à zéro : il n’y a rien à ajouter.</p>}
      {!credit && amounts && eInvoiceOddDue(inv) && (
        <p className="text-warning">Le reste à payer du fichier n’est pas le TTC moins ce qui est déjà versé. La fiche partira du TTC : vérifiez la somme avant de payer.</p>
      )}
      {!credit && inv.gross > 0 && inv.toPay <= 0 && <p className="muted">D’après le fichier, tout est déjà payé. Une fois la facture ajoutée, écrivez son paiement avec « Payer… ».</p>}
      {!follows && supplierField && supplierType !== null && (
        <Pick label={supplierField.label} value={supplier} onChange={setSupplier} empty="Aucun" options={named(cfg.supplierField)}>
          {mayAdd && <option value={NEW}>Ajouter « {inv.seller} » au projet</option>}
        </Pick>
      )}
      {!follows && cfg.orderField && fieldOf(cfg.orderField) && (
        <Pick label={fieldOf(cfg.orderField)!.label} value={order} onChange={setOrder} empty="Aucune" options={named(cfg.orderField)} hint={inv.order ? `Le fichier cite « ${inv.order} ».` : undefined} />
      )}
      {!follows && orderSupplier && supplierName && supplierKey(orderSupplier.label) !== supplierKey(supplierName) && <p className="text-warning">Cette commande a un autre fournisseur : {orderSupplier.label}.</p>}
      {!follows && cfg.contractField && fieldOf(cfg.contractField) && <Pick label={fieldOf(cfg.contractField)!.label} value={contractId} onChange={setContract} empty="Aucun" options={named(cfg.contractField)} />}
      {!follows && cfg.budgetLineField && fieldOf(cfg.budgetLineField) && <Pick label={fieldOf(cfg.budgetLineField)!.label} value={lineId} onChange={setLine} empty="Aucune" options={named(cfg.budgetLineField)} hint="Sans elle, le montant peut manquer au budget." />}
      {amounts && vat === null && inv.net !== inv.gross && eInvoiceBasis(inv, null, 'ht') === 'ht' && (
        <FormField label="Montant à écrire" htmlFor={`${id}-basis`} hint="Comme vos autres factures.">
          <select id={`${id}-basis`} value={chosen} onChange={(e) => setChosen(e.target.value as VatBasis)}>
            <option value="ttc">Toutes taxes comprises (TTC)</option>
            <option value="ht">Hors taxes (HT)</option>
          </select>
        </FormField>
      )}
      {amounts && vat !== null && <p className="small muted">Le montant s’écrit en {eInvoiceBasis(inv, vat, chosen) === 'ht' ? 'HT' : 'TTC'}, avec la TVA du fichier.</p>}
      {!credit && amounts && inv.prepaid > 0 && inv.toPay > 0 && (
        <>
          {paid > 0 && (
            <label className="check">
              <input type="checkbox" checked={deposit} onChange={(e) => setDeposit(e.target.checked)} /> Déduire l’acompte de <Money value={paid} currency={shown} />
            </label>
          )}
          <p className="small muted">{paid > 0 ? 'Cochez si la facture de cet acompte est déjà dans le projet. Sinon, écrivez cette somme comme un premier paiement, avec « Payer… ».' : 'Écrivez la somme déjà versée comme un premier paiement, avec « Payer… ».'}</p>
        </>
      )}
      {double && !twice && (
        <p className="text-warning">
          <strong>{double.ref}</strong> porte déjà ce numéro, chez {double.supplier}. Vérifiez que ce n’est pas la même.
        </p>
      )}
      {twice && (
        <>
          <p className="text-danger">
            {credit ? 'Cet avoir' : 'Cette facture'} est déjà dans le projet : <strong>{double.ref}</strong>.
          </p>
          <label className="check">
            <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> L’ajouter quand même
          </label>
        </>
      )}
    </Dialog>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{children}</td>
    </tr>
  );
}
