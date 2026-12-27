/**
 * Participants d'une réunion (UC-30 ; CH-53) : liste, rôle, présence et adresse électronique **facultative**, reprise par le
 * geste « Ajouter les participants » de l'envoi du compte rendu. Rendu en préparation et en tenue.
 * Le nom propose la liste des personnes ; il se tape aussi librement, pour un invité extérieur, qui n'y entre pas.
 */
import { useRef, useState, type FormEvent } from 'react';
import { ATTENDANCES, PARTICIPANT_EMAIL_MAX, type Attendance, type MeetingDetail, type Participant } from '../../../core/contracts/api/meetings';
import { findType } from '../../../core/domain/method-model';
import { toIsoDate } from '../../../core/domain/dates';
import { ofName } from '../../../core/domain/text';
import { notedNames, notedParticipants } from '../../../core/meetings/noted-participants';
import { missingParticipants } from '../../../core/meetings/participant-names';
import { call } from '../../api/client';
import { usePeople } from '../../components/people-context';
import { plural } from '../../components/text';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ATTENDANCE_LABELS, markAllPresent, refusedWords, takeParticipants, useAddQueue, useStepGuard } from './common';
import { useRunner } from '../../components/use-runner';

/** `inSession` : pendant la tenue, la personne qu'on ajoute est là ; avant, sa présence n'est pas encore connue. */
export function Participants({ detail, ctx, inSession = false }: { detail: MeetingDetail; ctx: ProjectContext; inSession?: boolean }) {
  const start: Attendance = inSession ? 'present' : 'unknown';
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [attendance, setAttendance] = useState<Attendance>(start);
  const { run, error, busy } = useRunner();
  const adder = useRunner();
  const typed = useRef('');
  typed.current = `${name}${role}${email}`;
  // Participant tapé et pas encore ajouté : quitter la rubrique ou l'étape demande confirmation.
  useStepGuard(typed.current.trim() !== '');
  const adds = useAddQueue<{ text: string; role: string; email: string; attendance: Attendance }>(
    async (sent) => !!(await adder.run(() => call('meetings.addParticipant', { meetingId: detail.meeting.id, name: sent.text, attendance: sent.attendance, ...(sent.role.trim() ? { role: sent.role } : {}), ...(sent.email.trim() ? { email: sent.email.trim() } : {}) }), (p) => (p.name === sent.text.trim() ? '' : `Participant inscrit sous le nom de sa fiche : ${p.name}`))),
    (sent) => {
      if (typed.current) return false;
      setName(sent.text);
      setRole(sent.role);
      setEmail(sent.email);
      setAttendance(sent.attendance);
      return true;
    },
  );
  const editable = detail.editable.content;
  const type = findType(ctx.method.definition, detail.meeting.typeKey);
  const noted = notedParticipants(type, detail.meeting.fields, detail.participants);
  const people = usePeople() ?? [];
  const suggested = missingParticipants({ people }, people, detail.participants);
  const takeNoted = () => {
    const names = notedNames(type, detail.meeting.fields, detail.participants);
    return run(() => takeParticipants(detail.meeting.id, names.map((n) => ({ name: n })), detail.participants), (n) => plural(n, 'participant ajouté', 'participants ajoutés', 'Aucun nom à reprendre'));
  };

  // UX-03 (D-642) : tout le monde est là, le cas courant, se note d'un geste ; les absents se corrigent ensuite un par un.
  const unknown = detail.participants.filter((p) => p.attendance === 'unknown').length;
  const held = inSession || (!!detail.date && detail.date <= toIsoDate(new Date()));
  /** Le bouton s'en va avec la dernière présence manquante : le focus va au titre du bloc, pas en haut de la page. */
  const heading = useRef<HTMLHeadingElement>(null);
  const noteAll = async () => {
    const n = await run(() => markAllPresent(detail.participants), (k) => plural(k, 'présence notée', 'présences notées'));
    if (n !== undefined) heading.current?.focus();
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    // Champs vidés dès l'envoi : le participant suivant se tape sans attendre ; la présence choisie ne se reporte pas (W3-3).
    setName('');
    setRole('');
    setEmail('');
    setAttendance(start);
    await adds.add({ text: name, role, email, attendance });
  };
  return (
    <section className="meetings-block" aria-labelledby="meetings-participants-h">
      <h3 id="meetings-participants-h" ref={heading} tabIndex={-1}>
        Participants
      </h3>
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
                    Présence {ofName(p.name)}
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
      {editable && held && unknown > 0 && (
        <p>
          <Button size="sm" disabled={busy} onClick={() => void noteAll()} data-all-present>
            {unknown === detail.participants.length ? 'Tous présents' : unknown === 1 ? 'Noter présente la personne qui reste' : `Noter présentes les ${unknown} personnes qui restent`}
          </Button>
        </p>
      )}
      {editable && (
        <form className="meetings-inline-form" onSubmit={add} data-add-participant>
          <div>
            <label htmlFor="meetings-part-name">Nom du participant</label>
            <input id="meetings-part-name" list="meetings-part-people" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            <datalist id="meetings-part-people">
              {suggested.map((p) => (
                <option key={p.name} value={p.name} />
              ))}
            </datalist>
          </div>
          <Button type="submit" disabled={!name.trim()}>
            Ajouter le participant
          </Button>
          <details className="meetings-part-more">
            <summary>Rôle, adresse et présence</summary>
            <div className="meetings-part-more-fields">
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
            </div>
          </details>
          <ErrorBanner error={adder.error} />
          {adds.refused.length > 0 && <p role="alert">{refusedWords(adds.refused)}</p>}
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
        Adresse {ofName(p.name)}
      </label>
      <input id={`meetings-email-${p.id}`} type="text" inputMode="email" value={value} placeholder="Facultative" maxLength={PARTICIPANT_EMAIL_MAX} autoComplete="off" onChange={(e) => setValue(e.target.value)} />
      {changed && (
        <Button data-shortcut="save" size="sm" type="submit" disabled={busy} aria-label={`Enregistrer l’adresse ${ofName(p.name)}`}>
          Enregistrer
        </Button>
      )}
    </form>
  );
}
