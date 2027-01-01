/** Onglet « Matériel » (D-777) : ce qui est en stock, ce qui est remis, à qui et où, la garantie et l'ancien matériel à reprendre. */
import { useMemo, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { EquipmentStatus, ProcurementConfig, ProcurementEquipmentRow, ProcurementSummary } from '../../../core/contracts/api/procurement';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { searchFold } from '../../../core/domain/search-text';
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { quantityText } from '../../../core/procurement';
import { call } from '../../api/client';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { PageActions } from '../../components/page-actions';
import { MoreRow, useSliced } from '../../components/slice-row';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { Button, EmptyState, ErrorBanner, FormField } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { StateBadge } from '../projects/StateBadge';
import { useEquipmentGesture } from '../registry';
import type { ProjectContext } from '../types';
import { EquipmentDialog, HandoverDialog } from './dialogs';

/** Ce que compare chaque titre (D-1543). */
const equipmentSorts = (def: MethodDefinition): SortColumns<ProcurementEquipmentRow> => ({
  ref: { value: (e) => e.ref },
  serial: { value: (e) => e.serial },
  holder: { value: (e) => [e.holder, e.place].filter((x) => !!x).join(', ') },
  warranty: { value: (e) => e.warranty },
  old: { value: (e) => e.old },
  state: { value: (e) => stateOrder(def, e.typeKey, e.state) },
});

type Show = '' | EquipmentStatus | 'old';

export function EquipmentPanel({ ctx, s, config }: { ctx: ProjectContext; s: ProcurementSummary; config: ProcurementConfig }) {
  const def = ctx.method.definition;
  const otherGesture = useEquipmentGesture();
  const [show, setShow] = useState<Show>('');
  const [find, setFind] = useState('');
  const [adding, setAdding] = useState(false);
  const [handing, setHanding] = useState<{ id: string; end: (saved: boolean) => void } | null>(null);
  const { run, error, busy } = useRunner({ once: true });
  const cfgOf = (typeKey: string) => config.equipment!.find((c) => c.typeKey === typeKey)!;
  const items = new Map(ctx.items.map((i) => [i.id, i]));
  const words = useMemo(() => new Map(s.equipment.map((e) => [e.id, searchFold([e.ref, e.title, e.serial, e.holder, e.place, e.old].filter(Boolean).join(' '))])), [s.equipment]);
  const oldOpen = (e: (typeof s.equipment)[number]) => e.status !== 'retired' && e.old !== null && e.oldReturned === null && !!cfgOf(e.typeKey).oldReturnedField;
  const wanted = searchFold(find);
  const shown = s.equipment.filter((e) => (show === '' || (show === 'old' ? oldOpen(e) : e.status === show)) && words.get(e.id)!.includes(wanted));
  const sorts = useMemo(() => equipmentSorts(def), [def]);
  const sort = useTableSort(`equipment ${ctx.project.id}`, shown, sorts);
  const cut = useSliced()(sort.rows, `${show} ${wanted}`);
  const count = (st: EquipmentStatus) => quantityText(s.equipment.filter((e) => e.status === st).reduce((n, e) => n + e.quantity, 0));
  const addable = config.equipment!.find((c) => itemWritable(ctx.project, def, c.typeKey));
  const writable = s.equipment.some((e) => itemWritable(ctx.project, def, e.typeKey));
  const old = s.equipment.filter(oldOpen).length;
  const row = handing && s.equipment.find((e) => e.id === handing.id);
  const item = handing && items.get(handing.id);
  return (
    <section className="finance procurement" data-procurement="materiel" aria-label="Matériel">
      <PageActions>
        {addable && (
          <Button variant="primary" data-shortcut="new" onClick={() => setAdding(true)}>
            Inscrire du matériel
          </Button>
        )}
        {s.equipment.length > 0 && <RegisterExportButton register="procurement" project={ctx.project} />}
      </PageActions>
      <ErrorBanner error={error} title="Rien n’a été enregistré." />
      {s.equipment.length === 0 ? (
        <EmptyState title="Aucun matériel inscrit dans ce projet">Inscrivez le matériel reçu, avec ses numéros de série, puis dites à qui il est remis.</EmptyState>
      ) : (
        <>
          <KeyFigures
            testId="materiel"
            label="Matériel en bref"
            figures={[
              { key: 'stock', label: 'En stock', value: count('stock') },
              { key: 'handed', label: 'Remis', value: count('handed') },
              ...(old > 0 ? [{ key: 'old', label: 'Anciens à reprendre', value: old, tone: 'warning' as const }] : []),
            ]}
          />
          <div className="procurement-entry-head">
            <FormField label="Montrer" htmlFor="procurement-equipment-show">
              <select id="procurement-equipment-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
                <option value="">Tout le matériel</option>
                <option value="stock">En stock</option>
                <option value="handed">Remis</option>
                <option value="old">Ancien à reprendre</option>
                <option value="retired">Retiré</option>
              </select>
            </FormField>
            <FormField label="Rechercher" htmlFor="procurement-equipment-find">
              <input id="procurement-equipment-find" type="search" value={find} placeholder="Numéro, personne, lieu" onChange={(e) => setFind(e.target.value)} />
            </FormField>
          </div>
          {shown.length === 0 && <p className="muted">Aucun matériel dans ce cas.</p>}
          <div className="table-wrap" hidden={shown.length === 0}>
            <table className="table" aria-label="Matériel du projet">
              <thead>
                <tr>
                  <SortTh by={sort} id="ref">Matériel</SortTh>
                  <SortTh by={sort} id="serial">Numéro de série</SortTh>
                  <SortTh by={sort} id="holder">Remis à</SortTh>
                  <SortTh by={sort} id="warranty">Garantie</SortTh>
                  <SortTh by={sort} id="old">Ancien matériel</SortTh>
                  <SortTh by={sort} id="state">Statut</SortTh>
                  {writable && <th scope="col">Gestes</th>}
                </tr>
              </thead>
              <tbody>
                {cut.shown.map((e) => {
                  const own = items.get(e.id);
                  const cfg = cfgOf(e.typeKey);
                  return (
                    <tr key={e.id} data-item-ref={e.ref} data-equipment={e.status}>
                      <td>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(e.id)}>
                          <span className="ref">{e.ref}</span> {e.title}
                        </button>
                        {e.quantity !== 1 && ` × ${quantityText(e.quantity)}`}
                      </td>
                      <td>{e.serial ?? <span className="muted">—</span>}</td>
                      <td>
                        {[e.holder, e.place].filter(Boolean).join(', ') || <span className="muted">—</span>}
                        {e.handover && <div className="small muted">le {formatDateFr(e.handover)}</div>}
                      </td>
                      <td>{e.warranty ? `${e.warrantyOver ? 'finie le' : 'jusqu’au'} ${formatDateFr(e.warranty)}` : <span className="muted">—</span>}</td>
                      <td>
                        {e.old ?? <span className="muted">—</span>}
                        {e.oldReturned && <div className="small muted">repris le {formatDateFr(e.oldReturned)}</div>}
                      </td>
                      <td>
                        <StateBadge workflow={findWorkflow(def, e.typeKey)} state={e.state} />
                      </td>
                      {writable && (
                        <td>
                          {own && itemWritable(ctx.project, def, e.typeKey) && (
                            <div className="procurement-gestures">
                              {e.status === 'stock' && (
                                <Button size="sm" onClick={(ev) => setHanding({ id: e.id, end: rowGestureFocus(ev.currentTarget) })}>
                                  Remettre…<span className="sr-only"> {e.ref}</span>
                                </Button>
                              )}
                              {e.status === 'handed' && oldOpen(e) && (
                                <Button
                                  size="sm"
                                  disabled={busy}
                                  onClick={(ev) => {
                                    const end = rowGestureFocus(ev.currentTarget);
                                    void run(() => call('items.update', { id: own.id, rev: own.rev, fields: { [cfg.oldReturnedField!]: s.today } }), `${e.ref} : ancien matériel repris.`).then((done) => end(!!done));
                                  }}
                                >
                                  Ancien repris<span className="sr-only"> {e.ref}</span>
                                </Button>
                              )}
                              {otherGesture(e)}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                <MoreRow slice={cut} what="matériels" span={writable ? 7 : 6} />
              </tbody>
            </table>
          </div>
        </>
      )}
      {adding && addable && <EquipmentDialog ctx={ctx} cfg={addable} line={null} onClose={() => setAdding(false)} />}
      {handing && row && item && (
        <HandoverDialog
          ctx={ctx}
          cfg={cfgOf(row.typeKey)}
          row={row}
          item={item}
          onClose={(saved) => {
            setHanding(null);
            if (saved) handing.end(true);
          }}
        />
      )}
    </section>
  );
}
