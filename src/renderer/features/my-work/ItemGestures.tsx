/** Gestes sur un élément de projet depuis « Mon travail » (D-563) : le terminer, le reporter, le mettre dans le plan du jour. */
import { useRef, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { cardHasDoneBox, doneAnnouncement } from '../../../core/domain/board-done';
import { postponed } from '../../../core/domain/work-due';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { formatDayOf } from '../../components/dates';
import { focusNeighbourRow } from '../../components/gesture-focus';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { useTaskGestures, type TaskGestures } from '../projects/tasks/use-task-gestures';
import { advanceDue, undoDue } from '../projects/views/use-due-repeat';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { writeMyDay } from '../projects/time/my-day-store';
import type { MyWorkRow } from './data';
import { DayDialog, dayChoices } from './DayDialogs';
import '../projects/tasks/tasks.css';

/** Carte sans étapes d'un tableau : sa case « Terminé », la même que sur le tableau et dans sa fiche (D-65, D-66). */
export async function tickCard(projectId: string, def: MethodDefinition, item: Item, done: boolean, toast: Pick<ReturnType<typeof useToast>, 'success' | 'info' | 'error'>): Promise<void> {
  await call('board.setDone', { itemId: item.id, done });
  // Une échéance qui se répète avance d'ici comme du tableau ; « Annuler » défait la case et l'avance ensemble.
  const advance = done ? advanceDue({ projectId, def }, item.id, () => true) : Promise.resolve(null);
  const undo = () =>
    void advance
      .then(async (note) => {
        if (!note?.run || !note.viewKey) return void (await call('board.setDone', { itemId: item.id, done: !done }));
        return undoDue({ projectId, viewKey: note.viewKey, def }, note.run, (c) => c('board.setDone', { itemId: item.id, done: !done }));
      })
      .then(
        (said) => toast.success(['C’est annulé.', said].filter(Boolean).join(' ')),
        (e: unknown) => toast.error('Rien n’a été annulé', [refusalText(toApiError(e))]),
      );
  void advance.then((note) => note && toast.info(note.text));
  toast.success(doneAnnouncement(item.ref, done), { actions: [{ label: 'Annuler', run: undo }] });
}

/** Case « terminée » d'un élément connu par son identifiant : il est relu au moment du geste. `onDone` : juste après l'avoir terminé. */
export function ItemCheck({ projectId, def, itemId, checkable, name, checked, onDone }: { projectId: string; def: MethodDefinition; itemId: string; /** Faux : ni statut « terminé », ni case « Terminé » sur un tableau. */ checkable: boolean; name: string; checked: boolean; onDone?: () => Promise<unknown> }) {
  const gestures = useTaskGestures(projectId, def);
  const toast = useToast();
  const [marking, setMarking] = useState(false);
  if (!checkable) return <span className="task-check-none" />;
  const mark = async (item: Item, done: boolean): Promise<true> => {
    setMarking(true);
    try {
      await tickCard(projectId, def, item, done, toast);
    } finally {
      setMarking(false);
    }
    return true;
  };
  const check = async (box: HTMLInputElement, done: boolean) => {
    try {
      const item = await call('items.get', { id: itemId });
      const changed = cardHasDoneBox(def, item.typeKey) ? await mark(item, done) : await gestures.check([item], done);
      if (!changed || !done) return;
      // La ligne terminée quitte la liste : le clavier passe à la case voisine au lieu de se perdre.
      focusNeighbourRow(box, '.task-check');
      await onDone?.();
    } catch (e) {
      toast.error('Rien n’a changé', [refusalText(toApiError(e))]);
    }
  };
  return (
    <>
      <input type="checkbox" className="task-check" aria-label={`Terminer ${name}`} checked={checked} disabled={gestures.busy || marking} onChange={(e) => void check(e.currentTarget, e.target.checked)} />
      {gestures.dialog}
    </>
  );
}

/** Reporte l'échéance d'éléments, de plusieurs projets s'il le faut, en un seul geste qui s'annule d'un coup. */
export async function postpone(gestures: TaskGestures, rows: readonly MyWorkRow[], day: string): Promise<boolean> {
  const defs = new Map(rows.map(({ p }) => [p.project.id, p.def]));
  const items: Item[] = await Promise.all(rows.map(({ e }) => call('items.get', { id: e.id })));
  return gestures.values(
    items,
    (item) => {
      const def = defs.get(item.projectId);
      const fields = def && postponed(def, item, day);
      return fields ? { fields } : { why: 'n’a pas d’échéance à reporter' };
    },
    `échéance le ${formatDayOf(day)}`,
  );
}

/** Bouton « … » d'une ligne : la cible du focus après un geste de ce menu. */
export const MENU = 'button[aria-haspopup="menu"]';

export function RowMenu({ row, today, off }: { row: MyWorkRow; today: string; off?: readonly string[] | undefined }) {
  return row.p.def ? <DefinedRowMenu row={row} def={row.p.def} today={today} off={off} /> : null;
}

const POSTPONE_TO: Readonly<Record<string, string>> = { 'Demain': 'à demain', 'Prochain jour de travail': 'au prochain jour de travail', 'Lundi prochain': 'à lundi prochain' };

function DefinedRowMenu({ row, def, today, off }: { row: MyWorkRow; def: MethodDefinition; today: string; off: readonly string[] | undefined }) {
  const gestures = useTaskGestures(row.p.project.id, def);
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const menu = useRef<HTMLSpanElement>(null);
  const run = (fn: () => Promise<unknown>) => {
    focusNeighbourRow(menu.current, MENU);
    void fn().catch((e: unknown) => toast.error('Rien n’a changé', [refusalText(toApiError(e))]));
  };
  const to = (day: string) => run(() => postpone(gestures, [row], day));
  const writable = row.p.writable?.has(row.e.id) ?? true;
  return (
    <span className="my-work-row-menu" ref={menu}>
      <MenuButton
        size="sm"
        bare
        floating
        label={<Sign kind="more" />}
        ariaLabel={`Actions pour ${qualifiedRef(row.p.project, row.e.ref)} « ${row.e.title} »`}
        entries={[
          { key: 'plan', label: 'Mettre dans mon plan du jour', onSelect: () => run(() => writeMyDay('myday.plan', { day: today, targets: [{ kind: 'item', id: row.e.id }] })) },
          ...(writable && !row.e.dateLabel ? [
          ...dayChoices(today, off).filter((c) => POSTPONE_TO[c.label]).map((c, i) => ({ key: c.label, label: `Reporter l’échéance ${POSTPONE_TO[c.label]}`, separatorBefore: i === 0, onSelect: () => to(c.day) })),
          { key: 'choose', label: 'Choisir une autre échéance…', onSelect: () => setAsking(true) },
          ] : []),
        ]}
      />
      {asking && <DayDialog title="Reporter l’échéance" subject={`${row.e.ref} « ${row.e.title} »`} from={today} off={off} confirm="Reporter" onPick={to} onClose={() => setAsking(false)} />}
      {gestures.dialog}
    </span>
  );
}

/** Les retards affichés, reportés au même jour en un geste ; dans un projet partagé, les siens seulement. Rien pour un seul : son menu suffit. */
export function PostponeLate({ rows, today, off }: { rows: readonly MyWorkRow[]; today: string; off?: readonly string[] | undefined }) {
  const known = rows.filter(({ p, e }) => p.def && (!p.writable || (p.writable.has(e.id) && p.mine?.itemIds.includes(e.id))));
  return known.length > 1 ? <PostponeButton rows={known} def={known[0]!.p.def!} today={today} off={off} /> : null;
}

function PostponeButton({ rows, def, today, off }: { rows: readonly MyWorkRow[]; def: MethodDefinition; today: string; off: readonly string[] | undefined }) {
  const gestures = useTaskGestures(rows[0]!.p.project.id, def);
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" className="my-work-postpone" disabled={gestures.busy} onClick={() => setAsking(true)}>
        Reporter les {rows.length} retards…
      </Button>
      {asking && (
        <DayDialog
          title="Reporter les retards"
          subject={`La nouvelle échéance vaut pour les ${rows.length} éléments en retard. Vous pourrez annuler.`}
          from={today}
          off={off}
          confirm="Reporter"
          onPick={(day) => void postpone(gestures, rows, day).catch((e: unknown) => toast.error('Rien n’a changé', [refusalText(toApiError(e))]))}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
