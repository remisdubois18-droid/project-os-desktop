/** Encart de la fiche d'une mise en production, d'un jalon ou d'une vague (D-790) : ses déroulés, ouverts dans une fenêtre, et « Préparer un déroulé ». */
import { useCallback, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { roleDate } from '../../../core/domain/method-model';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { RUNSHEET_STATE_LABELS, runsheetState } from '../../../core/runsheets/model';
import { waveTypeOf } from '../../../core/rollout/config';
import { waveSteps } from '../../../core/rollout/runsheet';
import { ReadFailed } from '../../components/query-state';
import { Button, Modal } from '../../components/ui';
import type { ItemFieldMarksContext } from '../types';
import { dayText, hourOf, useRunsheets } from './data';
import { SheetDialog } from './dialogs';
import { RunsheetView } from './RunsheetView';
import { defaultStart } from './start';
import './runsheets.css';

export function ItemRunsheets({ item, type, sheet }: { item: Item; type: ObjectTypeDef; sheet: NonNullable<ItemFieldMarksContext['sheet']> }) {
  const q = useRunsheets(item.projectId, item.id);
  const [shown, setShown] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { items } = sheet;
  const def = sheet.method.definition;
  const wave = type.key === waveTypeOf(def);
  const prepare = useCallback((id: string) => waveSteps(def, items, id), [def, items]);
  const may = (right: 'edit' | 'delete') => sheet.writable && hasTeamRight(sheet.teamRights ? { teamRights: sheet.teamRights } : {}, 'pilotage', right);
  const list = q.data ?? [];
  const open = list.find((r) => r.id === shown);
  if (!may('edit') && list.length === 0 && !q.failed) return null;
  return (
    <section className="runsheet-item" aria-label="Déroulé heure par heure" data-testid="item-runsheets">
      <strong className="small">Déroulé heure par heure</strong>
      {q.failed && <ReadFailed what="les déroulés" error={q.error!} onRetry={q.reload} />}
      {list.map((r) => (
        <button key={r.id} type="button" className="link-button" onClick={() => setShown(r.id)}>
          {r.title}, le {dayText(r.startAt)} à {hourOf(r.startAt)} ({RUNSHEET_STATE_LABELS[runsheetState(r)].toLowerCase()})
        </button>
      ))}
      {may('edit') && (
        <Button size="sm" onClick={() => setCreating(true)}>
          Préparer un déroulé
        </Button>
      )}
      {open && (
        <Modal title="Déroulé heure par heure" wide onClose={() => setShown(null)} footer={<Button onClick={() => setShown(null)}>Fermer</Button>}>
          <RunsheetView key={open.id} sheet={open} project={{ id: item.projectId, code: null, name: open.title }} writable={may('edit')} removable={may('delete')} items={[item]} onShow={setShown} />
        </Modal>
      )}
      {creating && (
        <SheetDialog
          projectId={item.projectId}
          mode="create"
          start={{ title: item.title, startAt: defaultStart(wave ? roleDate(type, item.fields, 'start', 'due') : roleDate(type, item.fields, 'date', 'due', 'start')), itemId: item.id, notes: '' }}
          items={[item]}
          {...(wave ? { prepare } : {})}
          onClose={() => setCreating(false)}
          onDone={(r) => {
            setCreating(false);
            setShown(r.id);
          }}
        />
      )}
    </section>
  );
}
