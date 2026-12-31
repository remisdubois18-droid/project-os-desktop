/** Gestes sur les lignes choisies d'une liste (D-561, UC-16) : une barre, une fenêtre par geste, un seul « Annuler ». */
import { useState, type FormEvent } from 'react';
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../../core/contracts/method';
import { namesIn } from '../../../../core/domain/fields';
import type { LabelRecord } from '../../../../core/domain/labels';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { referenceChoices } from '../../../../core/domain/reference-choices';
import { useQuery } from '../../../api/hooks';
import { conflictsAfterDeletion } from '../removal-conflicts';
import { BookingNotice } from '../BookingNotice';
import { RepeatNotice } from '../status-repeat/RepeatNotice';
import { TimerNotice } from '../time/StopTimer';
import { deleteChildrenText } from '../wbs/wbs-messages';
import { FieldInput } from '../../../components/FieldInput';
import { MenuButton, type MenuEntry } from '../../../components/Menu';
import { plural } from '../../../components/text';
import { publishBarHeight } from '../../../components/bar-height';
import { Button, FormField, Modal } from '../../../components/ui';
import { addPatch, dueShifted, fieldPatch, holdsMany, roleKey, rolePatch, sameField, sharedFields, shiftDue } from './list-edit';
import { mergeableType } from '../../../../core/merge/item-merge';
import { MERGE_ENTRY, MergeDialog } from '../merge/MergeDialog';
import { TRANSFER_ENTRY, TransferDialog } from '../transfer/TransferDialog';
import type { TaskGestures } from './use-task-gestures';

export type BulkKind = 'state' | 'assignee' | 'due' | 'label' | 'field' | 'phase' | 'parent' | 'delete';
const TITLES: Record<BulkKind, string> = { state: 'Changer le statut', assignee: 'Changer le responsable', due: 'Changer l’échéance', label: 'Étiqueter', field: 'Changer une autre information', phase: 'Changer l’étape', parent: 'Ranger sous un autre élément', delete: 'Mettre à la corbeille' };

export interface ListBulkBarProps {
  def: MethodDefinition;
  /** Lignes choisies encore affichées. */
  items: readonly Item[];
  /** Tous les éléments du projet : parents possibles. */
  all: readonly Item[];
  labels: readonly LabelRecord[];
  gestures: TaskGestures;
  /** Droit de suppression sur toutes les lignes choisies. */
  canDelete: boolean;
  onClear: () => void;
}

const publishBar = publishBarHeight('--barre-choix');

export function ListBulkBar(p: ListBulkBarProps) {
  const { def, items } = p;
  const [kind, setKind] = useState<BulkKind | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [merging, setMerging] = useState(false);
  const [one, two] = items;
  const mergeable = p.canDelete && items.length === 2 && one!.typeKey === two!.typeKey && mergeableType(def, one!.typeKey);
  const types = [...new Set(items.map((i) => i.typeKey))].flatMap((k) => findType(def, k) ?? []);
  const has = (role: 'assignee' | 'due') => types.some((t) => roleKey(def, t.key, role));
  const go = (k: BulkKind) => () => setKind(k);
  const more: MenuEntry[] = [
    ...(p.labels.length > 0 ? [{ key: 'label', label: 'Étiqueter…', onSelect: go('label') }] : []),
    { key: 'field', label: 'Autre information…', onSelect: go('field') },
    ...(def.phases.length > 0 ? [{ key: 'phase', label: 'Étape…', onSelect: go('phase') }] : []),
    { key: 'parent', label: 'Ranger sous…', onSelect: go('parent') },
    { key: 'transfer', label: TRANSFER_ENTRY, onSelect: () => setLeaving(true) },
    ...(mergeable ? [{ key: 'merge', label: MERGE_ENTRY, onSelect: () => setMerging(true) }] : []),
    ...(p.canDelete ? [{ key: 'delete', label: 'Mettre à la corbeille…', onSelect: go('delete'), separatorBefore: true }] : []),
  ];
  return (
    <div ref={publishBar} className="list-bulk" role="region" aria-label="Lignes choisies" data-testid="list-bulk">
      <strong role="status">{plural(items.length, 'ligne choisie', 'lignes choisies')}</strong>
      {types.some((t) => t.workflow) && (
        <Button size="sm" disabled={p.gestures.busy} onClick={go('state')}>
          Changer le statut…
        </Button>
      )}
      {has('assignee') && (
        <Button size="sm" disabled={p.gestures.busy} onClick={go('assignee')}>
          Changer le responsable…
        </Button>
      )}
      {has('due') && (
        <Button size="sm" disabled={p.gestures.busy} onClick={go('due')}>
          Changer l’échéance…
        </Button>
      )}
      <MenuButton label="Autres gestes" size="sm" floating testId="list-bulk-more" entries={more} />
      <Button size="sm" variant="ghost" onClick={p.onClear}>
        Ne plus choisir
      </Button>
      {leaving && items[0] && <TransferDialog projectId={items[0].projectId} itemIds={items.map((i) => i.id)} onClose={() => setLeaving(false)} onMoved={p.onClear} />}
      {merging && one && two && <MergeDialog projectId={one.projectId} ids={[one.id, two.id]} onClose={() => setMerging(false)} onMerged={p.onClear} />}
      {kind && <BulkDialog key={kind} kind={kind} {...p} onClose={() => setKind(null)} />}
    </div>
  );
}

/** `named` : le geste vient d'un seul élément, nommé au lieu d'être compté (clic droit, D-1389). */
export function BulkDialog({ kind, named = false, def, items, all, labels, gestures, onClear, onClose }: ListBulkBarProps & { kind: BulkKind; named?: boolean; onClose: () => void }) {
  const [value, setValue] = useState<FieldValue>(null);
  const [days, setDays] = useState('1');
  const fields = sharedFields(def, items);
  const roles = (role: 'assignee' | 'due') => new Set(items.map((i) => roleKey(def, i.typeKey, role)));
  const others = fields.filter((f) => !roles('assignee').has(f.key) && !roles('due').has(f.key));
  const [fieldKey, setFieldKey] = useState(others[0]?.key ?? '');
  // Une liste se complète d'office : remplacer celle de chaque ligne se demande (D-1382).
  const startMode = (f: FieldDef | undefined) => (f && holdsMany(f) ? 'add' : 'set');
  const [mode, setMode] = useState<'add' | 'set' | 'shift' | 'remove'>(() => (kind === 'field' ? startMode(others[0]) : 'set'));
  const field = kind === 'field' ? others.find((f) => f.key === fieldKey) : kind === 'assignee' ? fields.find((f) => roles('assignee').has(f.key)) : kind === 'due' ? fields.find((f) => roles('due').has(f.key)) : undefined;
  const states = [...new Set([...new Set(items.map((i) => i.typeKey))].flatMap((k) => findWorkflow(def, k)?.states.map((s) => s.label) ?? []))];
  const chosen = new Set(items.map((i) => i.id));
  // Un parent choisi parmi les lignes, ou plus bas que l'une d'elles, ferait une boucle.
  const byId = new Map(all.map((i) => [i.id, i]));
  const inside = (i: Item): boolean => {
    const seen = new Set<string>();
    for (let at: Item | undefined = i; at && !seen.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) {
      if (chosen.has(at.id)) return true;
      seen.add(at.id);
    }
    return false;
  };
  // Mêmes avertissements que la fiche avant une suppression.
  const orphans = kind === 'delete' ? all.filter((i) => i.parentId && chosen.has(i.parentId) && !chosen.has(i.id) && !i.deletedAt).length : 0;
  const projectId = items[0]?.projectId;
  const awaited = useQuery(() => (kind === 'delete' && projectId ? conflictsAfterDeletion(projectId, [...chosen]) : Promise.resolve(0)), [kind, projectId], () => false).data ?? 0;
  const text = typeof value === 'string' ? value : '';
  const shift = Number(days);
  const takesField = kind === 'assignee' || kind === 'due' || kind === 'field';
  // Effacer se demande : une valeur vide ne s'écrit jamais par oubli.
  const written: FieldValue = mode === 'remove' ? null : value;
  const ready = kind === 'state' || kind === 'label' ? text !== '' : kind === 'due' && mode === 'shift' ? Number.isInteger(shift) && shift !== 0 && Math.abs(shift) <= 3650 : takesField ? !!field && (mode === 'remove' || !sameField(value, null)) : true;

  const run = async (): Promise<boolean> => {
    if (kind === 'state') return gestures.status(items, text);
    if (kind === 'assignee') return gestures.values(items, rolePatch(def, 'assignee', written), written ? `responsable : ${text}` : 'plus de responsable');
    if (kind === 'due') return mode === 'shift' ? gestures.values(items, shiftDue(def, shift), dueShifted(shift)) : gestures.values(items, rolePatch(def, 'due', written), written ? 'échéance changée' : 'échéance retirée');
    if (kind === 'label') {
      const label = labels.find((l) => l.id === text);
      return !!label && gestures.label(items, label, mode !== 'remove');
    }
    if (kind === 'phase') return gestures.values(items, () => ({ phase: text || null }), 'étape changée');
    if (kind === 'parent') return gestures.parent(items, byId.get(text) ?? null);
    if (kind === 'delete') return gestures.remove(items);
    if (field && mode === 'add') return gestures.values(items, addPatch(def, field.key, namesIn(value)), `« ${field.label} » complété`);
    return !!field && gestures.values(items, fieldPatch(def, field.key, written), `« ${field.label} » ${written === null ? 'effacé' : 'changé'}`);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || gestures.busy) return;
    void run().then((ok) => {
      if (!ok) return;
      onClose();
      if (kind === 'delete') onClear();
    });
  };
  const select = (label: string, options: readonly { value: string; label: string }[], none: string | null) => (
    <FormField label={label} htmlFor="list-bulk-value">
      <select id="list-bulk-value" data-autofocus value={text} onChange={(e) => setValue(e.target.value || null)}>
        {none !== null ? <option value="">{none}</option> : text === '' && <option value="">Choisir…</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  );
  const choice = (m: typeof mode, label: string) => (
    <label className="checkbox">
      <input type="radio" name="list-bulk-mode" checked={mode === m} onChange={() => setMode(m)} />
      {label}
    </label>
  );
  return (
    <Modal
      title={TITLES[kind]}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant={kind === 'delete' ? 'danger' : 'primary'} type="submit" form="list-bulk-form" disabled={!ready || gestures.busy}>
            {kind === 'delete' ? 'Mettre à la corbeille' : 'Appliquer'}
          </Button>
        </>
      }
    >
      {kind === 'delete' && <TimerNotice scope={{ itemIds: items.map((i) => i.id) }} once="ces éléments supprimés" />}
      {kind === 'delete' && projectId && <RepeatNotice projectId={projectId} itemIds={items.map((i) => i.id)} />}
      {kind === 'delete' && projectId && <BookingNotice projectId={projectId} itemIds={items.map((i) => i.id)} />}
      <form id="list-bulk-form" className="list-bulk-form" onSubmit={submit}>
        <p className="muted">
          {named ? `${items[0]!.ref} « ${items[0]!.title} »` : `${plural(items.length, 'ligne choisie', 'lignes choisies')} : ${items.slice(0, 5).map((i) => i.ref).join(', ')}${items.length > 5 ? '…' : '.'}`}
        </p>
        {kind === 'state' && select('Nouveau statut', states.map((s) => ({ value: s, label: s })), null)}
        {kind === 'phase' && select('Nouvelle étape', def.phases.map((x) => ({ value: x.key, label: x.label })), 'Sans étape')}
        {kind === 'parent' && select('Ranger sous', all.filter((i) => !i.deletedAt && !inside(i)).map((i) => ({ value: i.id, label: `${i.ref} ${i.title}` })), 'Aucun : à la racine')}
        {kind === 'label' && (
          <>
            <div className="list-bulk-modes">
              {choice('set', 'Poser')}
              {choice('remove', 'Retirer')}
            </div>
            {select('Étiquette', labels.map((l) => ({ value: l.id, label: l.name })), null)}
          </>
        )}
        {kind === 'due' && mode === 'shift' && (
          <FormField label="Nombre de jours" htmlFor="list-bulk-days" hint="Un nombre négatif avance l’échéance. Les lignes sans échéance ne changent pas.">
            <input id="list-bulk-days" type="number" step={1} min={-3650} max={3650} value={days} onChange={(e) => setDays(e.target.value)} />
          </FormField>
        )}
        {kind === 'field' && (
          <FormField label="Information" htmlFor="list-bulk-field">
            <select
              id="list-bulk-field"
              data-autofocus
              value={fieldKey}
              onChange={(e) => {
                setFieldKey(e.target.value);
                setValue(null);
                if (mode !== 'remove') setMode(startMode(others.find((f) => f.key === e.target.value)));
              }}
            >
              {others.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {takesField && (
          <div className="list-bulk-modes">
            {field && holdsMany(field) && choice('add', 'Ajouter à la liste')}
            {choice('set', field && holdsMany(field) ? 'Remplacer la liste' : 'Nouvelle valeur')}
            {kind === 'due' && choice('shift', 'Décaler')}
            {choice('remove', 'Effacer')}
          </div>
        )}
        {field && (mode === 'set' || mode === 'add') && (
          <FormField label={field.label} htmlFor="list-bulk-value">
            <FieldInput id="list-bulk-value" def={{ ...field, required: false }} value={value} onChange={setValue} referenceOptions={referenceChoices(all, field.refType)} />
          </FormField>
        )}
        {kind === 'delete' && <p>Vous pourrez les restaurer depuis la corbeille du projet.</p>}
        {orphans > 0 && <p>{deleteChildrenText(orphans)}</p>}
        {awaited > 0 && <p>Attention : {plural(awaited, 'dépendance sera signalée', 'dépendances seront signalées')} en conflit, car un autre élément attend ces lignes.</p>}
      </form>
    </Modal>
  );
}
