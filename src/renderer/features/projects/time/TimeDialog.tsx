/**
 * Ajouter un temps passé sur un élément (D-562, UC-18) : à la main depuis la fiche, ou à l'arrêt du minuteur. La durée se dit en heures et
 * minutes ; elle s'ajoute au temps déjà saisi ce jour-là, dans l'unité de la méthode. Rien ne s'écrit sans l'accord de la personne.
 */
import { useState } from 'react';
import { formatAmount, roundAmount } from '../../../../core/finance/format';
import { isIsoDate, toIsoDate } from '../../../../core/domain/dates';
import { readDuration, readMinutes, TOO_LONG } from '../../../../core/domain/quick-add';
import { DAY_HOURS_DEFAULT, quantityOf, unitKind } from '../../../../core/timesheets/convert';
import { timeDoubts } from '../../../../core/timesheets/doubts';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useToast } from '../../../components/toast';
import { addTime } from './add-time';
import { tellMyDay } from './my-day-store';
import { timerStart } from './timer-words';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';

export interface TimedItem {
  projectId: string;
  itemId: string;
  ref: string;
  title: string;
}

export function TimeDialog({ target, minutes, day: firstDay, timer = false, onSaved, onDrop, onClose }: { target: TimedItem; minutes?: number; day?: string; timer?: boolean; onSaved: () => void; onDrop?: () => void; onClose: () => void }) {
  const toast = useToast();
  // `null` : la personne n'a rien tapé, la durée du minuteur est proposée.
  const [own, setText] = useState<string | null>(null);
  const [day, setDay] = useState(firstDay ?? toIsoDate(new Date()));
  const [hours, setHours] = useState(String(DAY_HOURS_DEFAULT));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof toApiError> | null>(null);
  const validDay = isIsoDate(day);
  const week = useQuery(() => (validDay ? call('timesheets.week', { projectId: target.projectId, weekOf: day }) : Promise.resolve(null)), [target.projectId, day], (n) => n.some((x) => x.entityKind === 'timesheet'));
  // `useQuery` garde la semaine d'avant pendant une lecture : seule celle qui contient le jour choisi compte.
  const data = validDay && week.data?.days.includes(day) ? week.data : null;
  const unit = data?.unit ?? null;
  const kind = unit === null ? null : unitKind(unit);
  const start = timer && minutes ? timerStart(minutes, unit) : null;
  const text = own ?? start?.text ?? '';
  const typed = Number(text.trim().replace(',', '.'));
  const read = kind ? readMinutes(text) : null;
  const dayHours = Number(hours.replace(',', '.'));
  const validHours = kind !== 'days' || (dayHours >= 1 && dayHours <= 24);
  const added = unit === null || !validHours ? null : kind ? (read === null ? null : quantityOf(read, unit, dayHours)) : typed > 0 ? roundAmount(typed) : null;
  const known = data?.rows.find((r) => r.itemId === target.itemId)?.cells.find((c) => c.day === day)?.quantity ?? 0;
  const dayTotal = (data?.rows ?? []).reduce((n, r) => n + (r.cells.find((c) => c.day === day)?.quantity ?? 0), added ?? 0);
  const doubts = unit !== null && added !== null && added > 0 ? timeDoubts([{ day, totals: [{ unit, total: roundAmount(dayTotal) }] }], toIsoDate(new Date())) : null;
  const person = data?.person ?? null;
  const unreadable = !kind ? 'Écrivez un nombre plus grand que zéro.' : readDuration(text) === null ? 'Durée illisible.' : TOO_LONG;
  const blocked = !data ? null : !data.configured ? 'Ce projet ne suit pas les temps passés : sa méthode ne le prévoit pas.' : !person || data.self?.id !== person.id ? 'Dites d’abord qui vous êtes dans la liste des personnes : le temps est noté à votre nom.' : null;

  const save = async () => {
    if (!data || !person || unit === null || added === null || added <= 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await addTime({ projectId: target.projectId, itemId: target.itemId, day, quantity: added, unit, personId: person.id, stopTimer: timer });
      if (timer) tellMyDay();
      toast.success(`Temps ajouté : ${formatAmount(added)} ${unit} sur « ${target.title} » (${target.ref}).`);
      onSaved();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={timer ? 'Enregistrer le temps du minuteur' : 'Ajouter un temps passé'}
      onClose={onClose}
      footer={
        <>
          {onDrop && (
            <Button variant="ghost" disabled={busy} onClick={onDrop}>
              Arrêter sans enregistrer
            </Button>
          )}
          <Button onClick={onClose}>{timer ? 'Laisser tourner' : 'Annuler'}</Button>
          <Button variant="primary" disabled={busy || !validDay || !!blocked || !person || !added} onClick={() => void save()}>
            Enregistrer le temps
          </Button>
        </>
      }
    >
      <form
        className="time-dialog"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p>
          <span className="ref">{target.ref}</span> {target.title}
        </p>
        <ErrorBanner error={error ?? week.error} />
        {week.loading && !data && <Spinner />}
        {blocked ? (
          <p role="status">{blocked}</p>
        ) : (
          <>
            {start?.advice && <p role="status">{start.advice}</p>}
            <div className="time-dialog-fields">
              <FormField label={kind || !unit ? 'Durée' : `Temps (${unit})`} htmlFor="time-spent" required hint={kind ? 'Par exemple : 45 min, 1 h 30.' : undefined} error={text.trim() && data && validHours && added === null ? unreadable : undefined}>
                <input id="time-spent" type="text" autoComplete="off" data-autofocus value={text} onChange={(e) => setText(e.target.value)} />
              </FormField>
              <FormField label="Jour" htmlFor="time-day" required>
                <input id="time-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
              </FormField>
              {kind === 'days' && (
                <FormField label="Heures par jour" htmlFor="time-day-hours" error={validHours ? undefined : 'Entre 1 et 24.'}>
                  <input id="time-day-hours" type="text" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
                </FormField>
              )}
            </div>
            {added !== null && unit && (
              <p className="muted small" role="status" data-testid="time-result">
                {added <= 0 ? 'C’est trop court pour être compté dans ce projet.' : `Compté ${formatAmount(added)} ${unit}${known > 0 ? `, en plus des ${formatAmount(known)} ${unit} déjà saisis ce jour-là` : ''}.`}
              </p>
            )}
            {doubts && (
              <p className="banner banner-warning" role="status" data-testid="time-doubts">
                {doubts}
              </p>
            )}
          </>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
