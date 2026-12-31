/**
 * Fenêtres du suivi des achats (D-774, D-776, D-777) : lignes d'une commande, livraison reçue, matériel inscrit, remis, facture payée. Les
 * gestes sont ceux de `core/procurement/gestures.ts`, chacun dans un seul lot.
 */
import { VAT_BASIS_LABELS, vatOf, vatOfItem } from '../../../core/vat';
import { useId, useState } from 'react';
import type { ProcurementConfig, ProcurementEquipmentRow, ProcurementEquipmentTypeConfig, ProcurementOrderLineRow, ProcurementPieceRow } from '../../../core/contracts/api/procurement';
import type { FieldDef } from '../../../core/contracts/method';
import type { FieldValue, Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { fileLink } from '../../../core/domain/link-fields';
import { photoPlaceRemoved } from '../../../core/documents/photo-place';
import { addOrderLines, deliveryTypes, handOver, quantityText, receiveDelivery, registerEquipment, serialList, type OrderLineDraft } from '../../../core/procurement';
import { call, withBatch } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { FileChoice } from '../../components/file-choice';
import { Dialog, NOT_PASSED } from '../../components/gesture-dialog';
import { readNumber } from '../../components/number-text';
import { plural } from '../../components/text';
import { Button, FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';

const today = () => toIsoDate(new Date());
/** Quantité ou prix : jamais négatif. */
const number = (s: string): number | null => {
  const n = readNumber(s);
  return n === null || n < 0 ? null : n;
};

/** Case remplie par autre chose qu'un nombre positif : le geste attend, rien n'est compté à zéro en silence. */
const unread = (s: string): boolean => s.trim() !== '' && number(s) === null;
/** Dit quelle case attend, et comment l'écrire. */
const wrongText = (what: string) => `${what} : écrivez un nombre positif, par exemple 1 250,50.`;

/** Champ de la méthode, tel que la fiche le montre (personne, texte, liste). */
function MethodField({ ctx, typeKey, field, value, onChange }: { ctx: ProjectContext; typeKey: string; field: string | undefined; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const def: FieldDef | undefined = findType(ctx.method.definition, typeKey)?.fields.find((f) => f.key === field);
  if (!def) return null;
  const options = def.type === 'reference' ? ctx.items.filter((i) => i.typeKey === def.refType).map((i) => ({ id: i.id, label: `${i.ref} ${i.title}` })) : undefined;
  return (
    <FormField label={def.label} hint={def.description} htmlFor={id}>
      <FieldInput def={def} id={id} value={value} onChange={(v: FieldValue) => onChange(typeof v === 'string' ? v : '')} {...(options ? { referenceOptions: options } : {})} />
    </FormField>
  );
}

type LineRow = { article: string; quantity: string; price: string; expected: string };
const EMPTY: LineRow = { article: '', quantity: '1', price: '', expected: '' };

export function OrderLinesDialog({ ctx, config, order, onClose }: { ctx: ProjectContext; config: ProcurementConfig; order: ProcurementPieceRow; onClose: () => void }) {
  const [rows, setRows] = useState<LineRow[]>([{ ...EMPTY }]);
  const runner = useRunner({ once: true });
  const cfg = deliveryTypes(ctx.method.definition, config, order.typeKey).line!;
  // TVA gérée : un article reprend la saisie de sa commande, HT ou TTC (D-1152).
  const vat = vatOf(ctx.project.fields);
  const own = ctx.items.find((i) => i.id === order.id);
  const basis = vat && own ? ` ${VAT_BASIS_LABELS[vatOfItem(ctx.method.definition, vat, own)?.entered ?? vat.entered]}` : '';
  const set = (i: number, patch: Partial<LineRow>) => setRows((all) => all.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const filled = rows.filter((r) => r.article.trim() !== '');
  const drafts: OrderLineDraft[] = filled.map((r) => ({ article: r.article.trim(), quantity: number(r.quantity) ?? 0, unitPrice: number(r.price), expected: r.expected || null }));
  const wrong = rows.flatMap((r, i) => [...(unread(r.quantity) ? [`Quantité ${i + 1}`] : []), ...(unread(r.price) ? [`Prix unitaire ${i + 1}`] : [])]);
  const save = async () => {
    const n = await runner.run(
      () => withBatch((c) => addOrderLines(c, ctx.project.id, cfg, order.id, drafts)),
      (x) => `${order.ref} : ${plural(x, 'article ajouté', 'articles ajoutés')}.`,
    );
    if (n !== undefined) onClose();
  };
  return (
    <Dialog title={`Ajouter des articles à ${order.ref}`} submit="Ajouter" ready={wrong.length === 0 && drafts.length > 0 && drafts.every((d) => d.quantity > 0)} runner={runner} onSubmit={() => void save()} onClose={onClose} wide>
      <div className="table-wrap">
        <table className="table procurement-entry" aria-label="Articles à ajouter">
          <thead>
            <tr>
              <th scope="col">Article</th>
              <th scope="col">Quantité</th>
              {cfg.unitPriceField && <th scope="col">Prix unitaire{basis}</th>}
              {cfg.expectedField && <th scope="col">Livraison attendue</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  <input aria-label={`Article ${i + 1}`} value={r.article} maxLength={500} onChange={(e) => set(i, { article: e.target.value })} {...(i === 0 ? { 'data-autofocus': '' } : {})} />
                </td>
                <td>
                  <input aria-label={`Quantité ${i + 1}`} inputMode="decimal" value={r.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
                </td>
                {cfg.unitPriceField && (
                  <td>
                    <input aria-label={`Prix unitaire ${i + 1}`} inputMode="decimal" value={r.price} onChange={(e) => set(i, { price: e.target.value })} />
                  </td>
                )}
                {cfg.expectedField && (
                  <td>
                    <input type="date" aria-label={`Livraison attendue ${i + 1}`} value={r.expected} onChange={(e) => set(i, { expected: e.target.value })} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {wrong.length > 0 && <p className="error small" role="alert">{wrongText(wrong[0]!)}</p>}
      <Button size="sm" onClick={() => setRows((all) => [...all, { ...EMPTY, expected: all.at(-1)?.expected ?? '' }])}>
        Ajouter une ligne
      </Button>
    </Dialog>
  );
}

export function ReceiveDialog({ ctx, config, order, lines, onClose }: { ctx: ProjectContext; config: ProcurementConfig; order: ProcurementPieceRow; lines: readonly ProcurementOrderLineRow[]; onClose: () => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const toast = useToast();
  const cfg = deliveryTypes(ctx.method.definition, config, order.typeKey);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [person, setPerson] = useState('');
  const [file, setFile] = useState('');
  const [checked, setChecked] = useState(false);
  const [got, setGot] = useState<Record<string, { delivered: string; refused: string; reason: string }>>({});
  const of = (l: ProcurementOrderLineRow) => got[l.id] ?? { delivered: '', refused: '', reason: '' };
  const set = (l: ProcurementOrderLineRow, patch: Partial<ReturnType<typeof of>>) => setGot((g) => ({ ...g, [l.id]: { ...of(l), ...patch } }));
  const entered = lines.map((line) => ({ line, delivered: number(of(line).delivered) ?? 0, refused: number(of(line).refused) ?? 0, reason: of(line).reason.trim() }));
  const wrong = lines.flatMap((l) => [...(unread(of(l).delivered) ? [`${l.title}, livré`] : []), ...(unread(of(l).refused) ? [`${l.title}, refusé`] : [])]);
  // Une livraison notée est une livraison arrivée (D-1221).
  const future = date > today();
  const save = async () => {
    const done = await runner.run(
      () => withBatch((c) => receiveDelivery(c, ctx.method.definition, config, { id: order.id, projectId: ctx.project.id, typeKey: order.typeKey }, { date, note: note.trim(), person, checked, lines: entered })),
      (r) => `Réception ${r.receipt.ref} enregistrée${r.completed > 0 ? ` : ${plural(r.completed, 'article complet', 'articles complets')}` : ''}.`,
    );
    if (!done) return;
    // Le bon se joint à la réception une fois créée : s'il ne se copie pas, la réception reste et la personne le sait.
    if (file && cfg.receipt?.fileField) {
      try {
        const { files, placeRemoved } = await call('cardfile.add', { itemId: done.receipt.id, sourcePath: file });
        const added = files.at(-1);
        const now = await call('items.get', { id: done.receipt.id });
        if (added) await call('items.update', { id: now.id, rev: now.rev, fields: { [cfg.receipt.fileField]: [fileLink(added.id, added.fileName)] } });
        if (placeRemoved) toast.info(photoPlaceRemoved(1).trim());
      } catch {
        toast.error(`Le bon n’a pas été joint à ${done.receipt.ref}. Ajoutez-le depuis sa fiche.`);
      }
    }
    onClose();
  };
  return (
    <Dialog title={`Recevoir une livraison de ${order.ref}`} submit="Enregistrer la réception" ready={wrong.length === 0 && date !== '' && !future && entered.some((l) => l.delivered > 0)} runner={runner} onSubmit={() => void save()} onClose={onClose} wide>
      <div className="procurement-entry-head">
        <FormField label="Reçu le" htmlFor={`${id}-date`} required error={future ? NOT_PASSED : undefined}>
          <input id={`${id}-date`} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
        {cfg.receipt?.noteField && (
          <FormField label="Numéro du bon de livraison" htmlFor={`${id}-note`}>
            <input id={`${id}-note`} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </FormField>
        )}
        {cfg.receipt && <MethodField ctx={ctx} typeKey={cfg.receipt.typeKey} field={cfg.receipt.personField} value={person} onChange={setPerson} />}
        {cfg.receipt?.fileField && (
          <FormField label="Bon de livraison à joindre" htmlFor={`${id}-file`}>
            <FileChoice id={`${id}-file`} value={file} choose={() => call('shell.chooseFile', { title: 'Bon de livraison' })} onChosen={setFile} onError={runner.setError} />
          </FormField>
        )}
      </div>
      <div className="finance-toolbar">
        <Button size="sm" onClick={() => setGot(Object.fromEntries(lines.map((l) => [l.id, { ...of(l), delivered: l.remaining === null ? '' : quantityText(l.remaining) }])))}>
          Tout est arrivé
        </Button>
      </div>
      <div className="table-wrap">
        <table className="table procurement-entry" aria-label="Quantités reçues">
          <thead>
            <tr>
              <th scope="col">Article</th>
              <th scope="col" className="finance-num">Reste à livrer</th>
              <th scope="col">Livré</th>
              {cfg.receiptLine?.refusedField && <th scope="col">Dont refusé</th>}
              {cfg.receiptLine?.reasonField && <th scope="col">Motif du refus</th>}
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>{l.title}</td>
                <td className="finance-num">{l.remaining === null ? '—' : quantityText(l.remaining)}</td>
                <td>
                  <input aria-label={`Quantité livrée : ${l.title}`} inputMode="decimal" value={of(l).delivered} onChange={(e) => set(l, { delivered: e.target.value })} />
                </td>
                {cfg.receiptLine?.refusedField && (
                  <td>
                    <input aria-label={`Quantité refusée : ${l.title}`} inputMode="decimal" value={of(l).refused} onChange={(e) => set(l, { refused: e.target.value })} />
                  </td>
                )}
                {cfg.receiptLine?.reasonField && (
                  <td>
                    <input aria-label={`Motif du refus : ${l.title}`} value={of(l).reason} maxLength={500} disabled={(number(of(l).refused) ?? 0) === 0} onChange={(e) => set(l, { reason: e.target.value })} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {wrong.length > 0 && <p className="error small" role="alert">{wrongText(wrong[0]!)}</p>}
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> La livraison est contrôlée
      </label>
    </Dialog>
  );
}

export function EquipmentDialog({ ctx, cfg, line, waiting = 0, onClose }: { ctx: ProjectContext; cfg: ProcurementEquipmentTypeConfig; line: ProcurementOrderLineRow | null; /** Reçus, pas encore inscrits. */ waiting?: number; onClose: () => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [title, setTitle] = useState(line?.title ?? '');
  const [serials, setSerials] = useState('');
  const [quantity, setQuantity] = useState(waiting > 0 ? quantityText(waiting) : '1');
  const [warranty, setWarranty] = useState('');
  const list = serialList(serials);
  const count = list.length || number(quantity) || 0;
  const save = async () => {
    const n = await runner.run(
      () => withBatch((c) => registerEquipment(c, ctx.project.id, cfg, { title: title.trim(), serials: list, quantity: count, orderLineId: line?.id ?? null, warranty })),
      (x) => `${plural(x, 'matériel inscrit', 'matériels inscrits')}.`,
    );
    if (n !== undefined) onClose();
  };
  return (
    <Dialog title="Inscrire du matériel" submit={list.length > 1 ? `Inscrire ${list.length} matériels` : 'Inscrire'} ready={title.trim() !== '' && count > 0} runner={runner} onSubmit={() => void save()} onClose={onClose}>
      <FormField label="Matériel" htmlFor={`${id}-title`} required>
        <input id={`${id}-title`} value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} data-autofocus="" />
      </FormField>
      {cfg.serialField && (
        <FormField label="Numéros de série, un par ligne" hint="Chaque numéro crée une fiche. Laissez vide pour un lot sans numéros." htmlFor={`${id}-serials`}>
          <textarea id={`${id}-serials`} rows={5} value={serials} onChange={(e) => setSerials(e.target.value)} />
        </FormField>
      )}
      {cfg.quantityField && list.length === 0 && (
        <FormField label="Quantité" htmlFor={`${id}-quantity`} error={unread(quantity) ? wrongText('Quantité') : undefined}>
          <input id={`${id}-quantity`} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </FormField>
      )}
      {cfg.warrantyField && (
        <FormField label="Fin de garantie" htmlFor={`${id}-warranty`}>
          <input id={`${id}-warranty`} type="date" value={warranty} onChange={(e) => setWarranty(e.target.value)} />
        </FormField>
      )}
    </Dialog>
  );
}

export function HandoverDialog({ ctx, cfg, row, item, onClose }: { ctx: ProjectContext; cfg: ProcurementEquipmentTypeConfig; row: ProcurementEquipmentRow; item: Item; onClose: (saved: boolean) => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const kept = (key: string | undefined) => (key && typeof item.fields[key] === 'string' ? (item.fields[key] as string) : '');
  const [holder, setHolder] = useState(kept(cfg.holderField));
  const [place, setPlace] = useState(kept(cfg.placeField));
  const [old, setOld] = useState(cfg.oldReturnedField && item.fields[cfg.oldReturnedField] ? '' : kept(cfg.oldField));
  const [date, setDate] = useState(today());
  const future = cfg.handoverField !== undefined && date > today();
  const save = async () => {
    const done = await runner.run(() => withBatch((c) => handOver(c, ctx.method.definition, cfg, item, { holder, place, date, old })), `${row.ref} est remis.`);
    if (done) onClose(true);
  };
  return (
    <Dialog title={`Remettre ${row.ref}`} submit="Remettre" ready={holder.trim() + place.trim() !== '' && !future} runner={runner} onSubmit={() => void save()} onClose={() => onClose(false)}>
      <p>
        <strong>{row.title}</strong>
        {row.serial && ` (${row.serial})`}
      </p>
      <MethodField ctx={ctx} typeKey={row.typeKey} field={cfg.holderField} value={holder} onChange={setHolder} />
      <MethodField ctx={ctx} typeKey={row.typeKey} field={cfg.placeField} value={place} onChange={setPlace} />
      {cfg.handoverField && (
        <FormField label="Remis le" htmlFor={`${id}-date`} error={future ? NOT_PASSED : undefined}>
          <input id={`${id}-date`} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      )}
      <MethodField ctx={ctx} typeKey={row.typeKey} field={cfg.oldField} value={old} onChange={setOld} />
    </Dialog>
  );
}

