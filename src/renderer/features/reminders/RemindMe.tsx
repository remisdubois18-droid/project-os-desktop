/**
 * « Me le rappeler » (D-602) : des moments tout faits, ou une date et une heure choisies. Le même menu sert à poser un rappel et à le
 * remettre à plus tard. `ItemReminders` est l'encart de la fiche d'un élément : ses rappels en attente et le bouton.
 */
import { useId, useRef, useState, type FormEvent } from 'react';
import type { PersonalReminder } from '../../../core/contracts/api/reminders';
import { localDay, localInstant, localTime, REMINDER_NOTE_MAX, reminderPresets, type ReminderWhen } from '../../../core/reminders/personal';
import { toApiError } from '../../api/client';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { ReadFailed } from '../../components/query-state';
import { useToast } from '../../components/toast';
import { Button, ConfirmClose, FormField, Modal } from '../../components/ui';
import { createReminder, moveReminder, removeReminder, restoreReminder, usePersonalReminders } from './personal-data';
import { CHOOSE_WHEN, DONE, isDue, LATER, momentOf, NEW_REMINDER, REMIND_ME, reminderText } from './personal-model';
import './personal.css';

/** Bouton à menu : un moment tout fait agit tout de suite, « Choisir… » ouvre la fenêtre. `due` : échéance de l'élément, s'il en a une. */
export function WhenMenu({ label, ariaLabel, due, dialogTitle, note, onChoose }: { label: string; ariaLabel?: string; due: string | null; dialogTitle: string; note?: string; onChoose(when: ReminderWhen, note?: string): Promise<string | null> }) {
  const [choosing, setChoosing] = useState(false);
  // Recalculés à chaque affichage de la liste : « Dans 1 heure » part du clic.
  const presets = reminderPresets(new Date(), due);
  const choose = (key: string) => {
    const fresh = reminderPresets(new Date(), due).find((p) => p.key === key);
    if (fresh) void onChoose(fresh.when);
    else setChoosing(true);
  };
  return (
    <>
      <MenuButton
        label={label}
        {...(ariaLabel ? { ariaLabel } : {})}
        size="sm"
        floating
        entries={[...presets.map((p) => ({ key: p.key, label: p.label, onSelect: () => choose(p.key) })), { key: 'choose', label: CHOOSE_WHEN, separatorBefore: true, onSelect: () => setChoosing(true) }]}
      />
      {choosing && <WhenDialog title={dialogTitle} note={note ?? ''} noteRequired={false} onClose={() => setChoosing(false)} onSave={onChoose} />}
    </>
  );
}

/** Date, heure et note. `onSave` rend la raison d'un refus, ou `null`. */
export function WhenDialog({ title, note: initial, noteRequired, onClose, onSave }: { title: string; note: string; noteRequired: boolean; onClose(): void; onSave(when: ReminderWhen, note: string): Promise<string | null> }) {
  const id = useId();
  const [start] = useState(() => {
    const soon = new Date(Date.now() + 3_600_000);
    return { day: localDay(soon), time: localTime(soon), note: initial };
  });
  const [day, setDay] = useState(start.day);
  const [time, setTime] = useState(start.time);
  const [note, setNote] = useState(start.note);
  const [leaving, setLeaving] = useState(false);
  const close = () => (day !== start.day || time !== start.time || note !== start.note ? setLeaving(true) : onClose());
  const [error, setError] = useState<{ field: 'note' | 'when' | 'save'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (noteRequired && !note.trim()) return setError({ field: 'note', text: 'Écrivez ce qu’il faut vous rappeler.' });
    const at = localInstant(day, time);
    if (at === null) return setError({ field: 'when', text: 'Choisissez une date et une heure.' });
    if (at <= new Date().toISOString()) return setError({ field: 'when', text: 'Ce moment est passé : choisissez une heure à venir.' });
    setBusy(true);
    const refused = await onSave({ kind: 'at', at }, note.trim());
    setBusy(false);
    if (refused) setError({ field: 'save', text: refused });
    else onClose();
  };
  return (
    <Modal
      title={title}
      onClose={close}
      ownQuestion
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy}>
            Poser le rappel
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={(e) => void submit(e)} noValidate>
        <FormField label={noteRequired ? 'Que faut-il vous rappeler ?' : 'Note (facultatif)'} htmlFor={`${id}-note`} error={error?.field === 'note' ? error.text : undefined}>
          <input id={`${id}-note`} type="text" maxLength={REMINDER_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>
        <div className="reminder-when">
          <FormField label="Date" htmlFor={`${id}-day`} error={error?.field === 'when' ? error.text : undefined}>
            <input id={`${id}-day`} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </FormField>
          <FormField label="Heure" htmlFor={`${id}-time`}>
            <input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </FormField>
        </div>
        {error?.field === 'save' && <p role="alert">{error.text}</p>}
      </form>
      {leaving && <ConfirmClose onContinue={() => setLeaving(false)} onDiscard={onClose} />}
    </Modal>
  );
}

/** Gestes d'un rappel, avec leur message ; « Fait » se défait. */
export function useReminderGestures() {
  const toast = useToast();
  /** Un refus est rendu à la fenêtre ouverte, et dit à l'écran quand il vient du menu. */
  const attempt = async (run: () => Promise<PersonalReminder>, fromMenu: boolean): Promise<string | null> => {
    try {
      const r = await run();
      toast.success(`Rappel posé : ${momentOf(r)}`);
      return null;
    } catch (e) {
      const { message } = toApiError(e);
      if (fromMenu) toast.error('Le rappel n’a pas pu être posé.', [message]);
      return message;
    }
  };
  return {
    create: (itemId: string | null, when: ReminderWhen, note?: string) => attempt(() => createReminder({ itemId, when, ...(note ? { note } : {}) }), note === undefined),
    move: (r: PersonalReminder, when: ReminderWhen, note?: string) => attempt(() => moveReminder(r, when, note), note === undefined),
    /** Vrai si le rappel est retiré. */
    done: async (r: PersonalReminder): Promise<boolean> => {
      try {
        await removeReminder(r);
      } catch (e) {
        toast.error('Le rappel n’a pas pu être retiré.', [toApiError(e).message]);
        return false;
      }
      const undo = () => void restoreReminder(r).catch((e: unknown) => toast.error('Le rappel n’a pas pu être remis.', [toApiError(e).message]));
      toast.success(`Rappel retiré : ${reminderText(r)}`, { actions: [{ label: 'Annuler', run: undo }] });
      return true;
    },
  };
}

export type ReminderGestures = ReturnType<typeof useReminderGestures>;

/** « Plus tard » et « Fait » d'une ligne. */
export function ReminderActions({ reminder: r, gestures }: { reminder: PersonalReminder; gestures: ReminderGestures }) {
  const row = useRef<HTMLSpanElement>(null);
  // La ligne disparaît avec son bouton : le focus va à la ligne voisine, sinon au premier bouton de l'encart.
  const finish = () => {
    const line = row.current?.closest('li');
    const near = (line?.nextElementSibling ?? line?.previousElementSibling)?.querySelector<HTMLElement>('.reminder-actions > button') ?? line?.closest('section')?.querySelector<HTMLElement>('button');
    void gestures.done(r).then((removed) => removed && near?.focus());
  };
  return (
    <span className="reminder-actions" ref={row}>
      <WhenMenu label={LATER} ariaLabel={`${LATER} : ${reminderText(r)}`} due={null} dialogTitle={LATER} note={r.note} onChoose={(when, note) => gestures.move(r, when, note)} />
      <Button size="sm" aria-label={`${DONE} : ${reminderText(r)}`} onClick={finish}>
        {DONE}
      </Button>
    </span>
  );
}

/** Encart de la fiche : les rappels de l'élément et « Me le rappeler ». */
export function ItemReminders({ itemId, due }: { itemId: string; due: string | null }) {
  const q = usePersonalReminders(itemId);
  const gestures = useReminderGestures();
  const now = new Date().toISOString();
  return (
    <section className="item-reminders" aria-label="Vos rappels sur cet élément" data-testid="item-reminders">
      <WhenMenu label={REMIND_ME} due={due} dialogTitle={REMIND_ME} onChoose={(when, note) => gestures.create(itemId, when, note)} />
      {q.failed && <ReadFailed what="vos rappels" error={q.error!} onRetry={q.reload} stale={q.data !== undefined} />}
      {(q.data ?? []).length > 0 && (
        <ul className="reminder-lines">
          {q.data!.map((r) => (
            <li key={r.id} data-reminder-due={isDue(r, now)}>
              <Sign kind="bell" />
              <span className="reminder-text">
                {momentOf(r)}
                {r.note && <span className="reminders-meta">{r.note}</span>}
              </span>
              <ReminderActions reminder={r} gestures={gestures} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** « Nouveau rappel », sans élément. */
export function NewReminder({ gestures }: { gestures: ReminderGestures }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        {NEW_REMINDER}
      </Button>
      {open && <WhenDialog title={NEW_REMINDER} note="" noteRequired onClose={() => setOpen(false)} onSave={(when, note) => gestures.create(null, when, note)} />}
    </>
  );
}
