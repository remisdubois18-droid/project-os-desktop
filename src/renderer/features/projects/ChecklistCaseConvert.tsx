/**
 * Fenêtre « Créer une carte » d'une case (T7b, UC-16 partiel) : dit le titre de la carte (le texte de la case, tel quel), la colonne où elle
 * sera rangée (sous la carte d'origine), l'échéance et le responsable repris, et — si l'échéance reprise est passée — que la carte comptera
 * comme en retard. La suite d'opérations est `case-convert-run.ts` (sans React), écrite en un seul lot (DATA-01, D-314 : rien si elle échoue). Échap
 * ferme ; le focus revient au bouton de la case (la fenêtre rend le focus au contrôle qui l'avait, L5). « Aujourd'hui » est un paramètre.
 */
import { useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { cutColumnName } from '../../../core/domain/board';
import { planCaseToCard } from '../../../core/domain/checklist-cases';
import { formatDateFr } from '../../../core/domain/dates';
import { call, runAtomically, withBatch, type Atomic } from '../../api/client';
import { Button, Modal } from '../../components/ui';
import { planCopyPlacements, type CopyCall } from './views/card-copy-run';
import { missingConvertRights, runCaseConvert, type ConvertResult, type ConvertRights } from './views/case-convert-run';
import { useCopyBoard } from './views/use-card-copy';
import {
  CONVERT_ASSIGNEE_NONE,
  CONVERT_BUSY,
  CONVERT_CANCEL,
  CONVERT_CONFIRM,
  CONVERT_DUE_NONE,
  CONVERT_KEEPS,
  CONVERT_LATE_COUNT,
  CONVERT_LATE_REMINDER,
  CONVERT_NOT_ATOMIC,
  CONVERT_NO_PLACE,
  CONVERT_TITLE,
  convertColumnLine,
  convertDueLine,
  convertLimit,
  convertMissing,
  convertTitleLine,
} from './checklist-text';

export interface ConvertEntry {
  id: string;
  text: string;
  assignee: string | null;
  dueOn: string | null;
}

export function ChecklistCaseConvert({
  entry,
  item,
  def,
  items,
  projectId,
  rights,
  today,
  onClose,
  onDone,
}: {
  entry: ConvertEntry;
  item: Item;
  def: MethodDefinition;
  items: Item[];
  projectId: string;
  rights: ConvertRights;
  /** Date du jour AAAA-MM-JJ, donnée par l'écran (jamais lue ici). */
  today: string;
  onClose: () => void;
  onDone: (result: ConvertResult) => void;
}) {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  const board = useCopyBoard(projectId, def, item.typeKey, items, true);
  const [busy, setBusy] = useState(false);
  if (!type) return null;
  const plan = planCaseToCard(type, entry);
  const placement = board.input ? planCopyPlacements(board.input, [item.id]) : null;
  const where = placement?.byOriginal.get(item.id) ?? null;
  const columnLabel = where && where.columnId !== null ? (board.input?.columns.find((c) => c.id === where.columnId)?.label ?? null) : null;
  const over = placement?.overLimit[0];
  const missing = missingConvertRights(rights, where !== null);
  const late = entry.dueOn !== null && entry.dueOn < today;
  const go = async () => {
    setBusy(true);
    try {
      // Lot (DATA-01, D-314) : la carte et la case notée vont ensemble ; un refus en cours n'écrit rien.
      const base: CopyCall = (m, p) => (call as unknown as CopyCall)(m, p);
      const { result, rolledBack } = await runAtomically(withBatch as unknown as Atomic<CopyCall>, base, (c) => runCaseConvert(c, item, type, entry, where, rights), (r) => !!r.item && r.marked);
      onDone(rolledBack ? { ...result, item: null, placed: false, marked: false } : result);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={CONVERT_TITLE}
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" data-autofocus disabled={busy || !board.ready || missing.length > 0} onClick={() => void go()}>
            {busy ? CONVERT_BUSY : CONVERT_CONFIRM}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {CONVERT_CANCEL}
          </Button>
        </>
      }
    >
      <div data-testid="convert-window">
        <p>{convertTitleLine(entry.text)}</p>
        <p>{where === null ? CONVERT_NO_PLACE : convertColumnLine(columnLabel === null ? null : cutColumnName(columnLabel))}</p>
        {over && <p>{convertLimit(over.label, over.count, over.limit)}</p>}
        {entry.dueOn !== null && plan.dueRole !== 'none' && <p>{convertDueLine(formatDateFr(entry.dueOn))}</p>}
        {entry.dueOn !== null && plan.dueRole === 'none' && <p>{CONVERT_DUE_NONE}</p>}
        {entry.assignee !== null && !plan.assigneeCopied && <p>{CONVERT_ASSIGNEE_NONE}</p>}
        {late && plan.dueRole === 'due' && <p role="status">{CONVERT_LATE_COUNT}</p>}
        {late && plan.dueRole === 'date' && <p role="status">{CONVERT_LATE_REMINDER}</p>}
        <p className="small muted">{CONVERT_KEEPS}</p>
        <p className="small muted">{CONVERT_NOT_ATOMIC}</p>
        {missing.length > 0 && <p role="alert">{convertMissing(missing)}</p>}
      </div>
    </Modal>
  );
}
