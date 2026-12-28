/** « Présences » d'une session (D-802) : qui était là. Les personnes présentes ont suivi la formation à la date écrite ici. */
import { useState } from 'react';
import { isIsoDate } from '../../../core/domain/dates';
import { presenceAllowed, recordAttendance, type Presence, type SessionRow, type TrainingConfig } from '../../../core/training';
import { withBatch } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

const CHOICES: readonly { key: Presence; label: string }[] = [
  { key: 'present', label: 'Présence' },
  { key: 'absent', label: 'Absence' },
  { key: 'unknown', label: 'Non noté' },
];

export function AttendanceDialog({ ctx, config, session, today, onClose }: { ctx: ProjectContext; config: TrainingConfig; session: SessionRow; today: string; onClose: () => void }) {
  const was = (status: string): Presence => (status === 'trained' ? 'present' : status === 'absent' ? 'absent' : 'unknown');
  // Lignes et versions de l'ouverture : ce qu'une autre personne note entre-temps est signalé, jamais effacé.
  const [{ registrations, items }] = useState(() => ({ registrations: session.registrations, items: ctx.items }));
  const byId = new Map(items.map((i) => [i.id, i]));
  const [marks, setMarks] = useState<ReadonlyMap<string, Presence>>(() => new Map(registrations.map((r) => [r.id, was(r.status)])));
  const last = session.end ?? session.date ?? today;
  const [date, setDate] = useState(last > today ? today : last);
  const { run, error, busy } = useRunner({ once: true });
  const future = isIsoDate(date) && date > today;
  const can = (id: string, mark: Presence) => presenceAllowed(ctx.method.definition, config, byId.get(id)!, mark, date);
  const locked = registrations.some((r) => CHOICES.some((c) => !can(r.id, c.key)));
  const dated = config.registrations.trainedOnField !== undefined;
  // Une présence déjà notée garde son jour : seules les réponses changées sont envoyées.
  const changed = new Map(registrations.flatMap((r) => (marks.get(r.id)! === was(r.status) ? [] : [[r.id, marks.get(r.id)!] as const])));
  const n = (m: Presence) => [...marks.values()].filter((x) => x === m).length;
  const send = async () => {
    const done = await run(() => withBatch((c) => recordAttendance(c, config, items, changed, date)), 'Présences enregistrées.');
    if (done) onClose();
  };
  return (
    <Modal
      title={`Présences : ${session.title}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || changed.size === 0 || (dated && (!isIsoDate(date) || future))} onClick={() => void send()}>
            Enregistrer
          </Button>
        </>
      }
    >
      {dated && (
        <FormField label="Formation suivie le" htmlFor="training-date" required error={future ? 'Ce jour n’est pas encore passé.' : undefined}>
          <input id="training-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      )}
      <p>
        <Button size="sm" onClick={() => setMarks(new Map(registrations.map((r) => [r.id, can(r.id, 'present') ? 'present' : marks.get(r.id)!])))}>
          Tout le monde était là
        </Button>
      </p>
      <div className="table-wrap">
        <table className="table training-attendance">
          <caption className="sr-only">Présence de chaque personne</caption>
          <thead>
            <tr>
              <th scope="col">Personne</th>
              {CHOICES.map((c) => (
                <th scope="col" key={c.key}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {registrations.map((r) => (
              <tr key={r.id} data-person={r.person}>
                <th scope="row">{r.person}</th>
                {CHOICES.map((c) => (
                  <td key={c.key}>
                    <input type="radio" name={`presence-${r.id}`} aria-label={`${r.person} : ${c.label.toLowerCase()}`} checked={marks.get(r.id) === c.key} disabled={!can(r.id, c.key)} onChange={() => setMarks(new Map(marks).set(r.id, c.key))} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {locked && <p className="small">Un choix grisé demande un passage par la fiche de l’inscription.</p>}
      <p className="small muted" role="status">
        {plural(n('present'), 'présence', 'présences')}, {plural(n('absent'), 'absence', 'absences')}, {n('unknown')} à noter.
      </p>
      <ErrorBanner error={error} title="Rien n’a été enregistré." />
    </Modal>
  );
}
