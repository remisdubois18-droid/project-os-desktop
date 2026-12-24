/**
 * Participants d'une réunion (UC-30 ; CH-53) : liste, rôle, présence et adresse électronique **facultative**, reprise par le
 * geste « Ajouter les participants » de l'envoi du compte rendu. Rendu en préparation et en tenue.
 * Le nom propose la liste des personnes ; il se tape aussi librement, pour un invité extérieur, qui n'y entre pas.
 */
import { useState, type FormEvent } from 'react';
import { ATTENDANCES, PARTICIPANT_EMAIL_MAX, type Attendance, type MeetingDetail, type Participant } from '../../../core/contracts/api/meetings';
import { findType } from '../../../core/domain/method-model';
import { notedNames, notedParticipants } from '../../../core/meetings/noted-participants';
import { missingParticipants } from '../../../core/meetings/participant-names';
import { call } from '../../api/client';
import { usePeople } from '../../components/people-context';
import { plural } from '../../components/text';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ATTENDANCE_LABELS, takeParticipants } from './common';
import { useRunner } from '../../components/use-runner';

/** `inSession` : pendant la tenue, la personne qu'on ajoute est là ; avant, sa présence n'est pas encore connue. */
export function Participants({ detail, ctx, inSession = false }: { detail: MeetingDetail; ctx: ProjectContext; inSession?: boolean }) {
  const start: Attendance = inSession ? 'present' : 'unknown';
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [attendance, setAttendance] = useState<Attendance>(start);
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  const type = findType(ctx.method.definition, detail.meeting.typeKey);
  const noted = notedParticipants(type, detail.meeting.fields, detail.participants);
  const people = usePeople() ?? [];
  const suggested = missingParticipants({ people }, people, detail.participants);
  const takeNoted = () => {
    const names = notedNames(type, detail.meeting.fields, detail.participants);
    return run(() => takeParticipants(detail.meeting.id, names.map((n) => ({ name: n })), detail.participants), (n) => plural(n, 'participant ajouté', 'participants ajoutés', 'Aucun nom à reprendre'));
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const sent = { name, role, email, attendance };
    const r = await run(() => call('meetings.addParticipant', { meetingId: detail.meeting.id, name: sent.name, attendance: sent.attendance, ...(sent.role.trim() ? { role: sent.role } : {}), ...(sent.email.trim() ? { email: sent.email.trim() } : {}) }), (p) => (p.name === sent.name.trim() ? '' : `Participant inscrit sous le nom de sa fiche : ${p.name}`));
    // Chaque champ n'est remis à zéro que s'il n'a pas changé pendant l'envoi : le participant suivant, commencé avant la
    // réponse, est gardé (recette Windows du 2026-12-16) ; la présence choisie pour ce participant ne se reporte pas sur le
    // suivant (W3-3).
    if (r) {
      setName((v) => (v === sent.name ? '' : v));
      setRole((v) => (v === sent.role ? '' : v));
      setEmail((v) => (v === sent.email ? '' : v));
      setAttendance((v) => (v === sent.attendance ? start : v));
    }
  };
  return (
    <section className="meetings-block" aria-labelledby="meetings-participants-h">
      <h3 id="meetings-participants-h">Participants</h3>
      <ErrorBanner error={error} />
      {noted ? (
        <p data-noted-participants>
          Notés dans la fiche : {noted}
          {editable && (
            <>
              <span className="muted small"> — Ajoutez ces personnes à la liste pour noter leur présence.</span>{' '}
              <Button size="sm" disabled={busy} onClick={() => void takeNoted()} data-take-noted>
                Reprendre ces noms
              </Button>
            </>
          )}
        </p>
      ) : detail.participants.length === 0 ? (
        <p className="muted">Aucun participant renseigné.</p>
      ) : (
        <table aria-label="Participants" className="table meetings-participants">
          <thead>
            <tr>
              <th scope="col">Nom</th>
              <th scope="col">Rôle</th>
              <th scope="col">Adresse</th>
              <th scope="col">Présence</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {detail.participants.map((p) => (
              <tr key={p.id} data-participant={p.name}>
                <td>{p.name}</td>
                <td>{p.role ?? '—'}</td>
                <td>
                  <ParticipantEmail participant={p} editable={editable} busy={busy} onSave={(value) => run(() => call('meetings.updateParticipant', { id: p.id, email: value }), value ? 'Adresse enregistrée' : 'Adresse retirée')} />
                </td>
                <td>
                  <label className="sr-only" htmlFor={`meetings-att-${p.id}`}>
                    Présence de {p.name}
                  </label>
                  <select
                    id={`meetings-att-${p.id}`}
                    value={p.attendance}
                    disabled={!editable || busy}
                    onChange={(e) => void run(() => call('meetings.updateParticipant', { id: p.id, attendance: e.target.value as Attendance }))}
                  >
                    {ATTENDANCES.map((a) => (
                      <option key={a} value={a}>
                        {ATTENDANCE_LABELS[a]}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {editable && (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => call('meetings.removeParticipant', { id: p.id }))} aria-label={`Retirer ${p.name}`}>
                      Retirer
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editable && (
        <form className="meetings-inline-form" onSubmit={add}>
          <div>
            <label htmlFor="meetings-part-name">Nom du participant</label>
            <input id="meetings-part-name" list="meetings-part-people" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            <datalist id="meetings-part-people">
              {suggested.map((p) => (
                <option key={p.name} value={p.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="meetings-part-role">Rôle (facultatif)</label>
            <input id="meetings-part-role" value={role} onChange={(e) => setRole(e.target.value)} maxLength={200} />
          </div>
          <div>
            <label htmlFor="meetings-part-email">Adresse électronique (facultative)</label>
            <input id="meetings-part-email" type="text" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={PARTICIPANT_EMAIL_MAX} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="meetings-part-att">Présence</label>
            <select id="meetings-part-att" value={attendance} onChange={(e) => setAttendance(e.target.value as Attendance)}>
              {ATTENDANCES.map((a) => (
                <option key={a} value={a}>
                  {ATTENDANCE_LABELS[a]}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={busy || !name.trim()}>
            Ajouter le participant
          </Button>
        </form>
      )}
    </section>
  );
}

/** Adresse d'un participant : lue, ajoutée, modifiée ou retirée (champ vide), enregistrée par un bouton explicite. */
function ParticipantEmail({ participant: p, editable, busy, onSave }: { participant: Participant; editable: boolean; busy: boolean; onSave: (value: string | null) => Promise<unknown> }) {
  const [value, setValue] = useState(p.email ?? '');
  const [prev, setPrev] = useState(p.email ?? '');
  // Adresse changée ailleurs (autre écran) : le champ suit la donnée.
  if ((p.email ?? '') !== prev) {
    setPrev(p.email ?? '');
    setValue(p.email ?? '');
  }
  if (!editable) return <>{p.email ?? '—'}</>;
  const changed = value.trim() !== (p.email ?? '');
  return (
    <form
      className="meetings-participant-email"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) void onSave(value.trim() || null);
      }}
    >
      <label className="sr-only" htmlFor={`meetings-email-${p.id}`}>
        Adresse de {p.name}
      </label>
      <input id={`meetings-email-${p.id}`} type="text" inputMode="email" value={value} placeholder="Facultative" maxLength={PARTICIPANT_EMAIL_MAX} autoComplete="off" onChange={(e) => setValue(e.target.value)} />
      {changed && (
        <Button data-shortcut="save" size="sm" type="submit" disabled={busy} aria-label={`Enregistrer l’adresse de ${p.name}`}>
          Enregistrer
        </Button>
      )}
    </form>
  );
}
