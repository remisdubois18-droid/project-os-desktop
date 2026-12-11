/**
 * Participants d'une réunion (UC-30 ; CH-53) : liste et présence en tenue, invitation d'un membre de
 * l'équipe en espace d'équipe (R-48 — `meetings.addParticipant` par `accountId`). Rendu en préparation
 * (inviter avant la réunion) et en tenue (présence pendant la réunion).
 * Compte invité : le compte doit exister et être actif (refus lisible du noyau sinon) ; son nom affiché
 * est celui du compte, jamais un nom libre. La copie en lecture seule de la réunion est remise par le
 * point à la prochaine synchronisation — l'invitation n'envoie rien par elle-même.
 *
 * Mandat D-288, suites-cr (D-310 Q6) : adresse électronique **facultative** d'un participant, reprise par le geste « Ajouter
 * les participants » de l'envoi du compte rendu. Aucune adresse n'est exigée.
 */
import { useState, type FormEvent } from 'react';
import { ATTENDANCES, PARTICIPANT_EMAIL_MAX, type Attendance, type MeetingDetail, type Participant } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { ATTENDANCE_LABELS, useRunner } from './common';

export function Participants({ detail }: { detail: MeetingDetail }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [attendance, setAttendance] = useState<Attendance>('present');
  const [accountId, setAccountId] = useState('');
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;

  // Invitation (CH-53) : seulement en espace d'équipe, et seulement si le compte courant peut lister les
  // comptes (`access.accounts`, droit lu sans trace — un compte qui ne peut pas les lister ne peut pas
  // non plus les inviter correctement, la fonction est alors masquée plutôt qu'elle n'échoue à l'envoi).
  const team = useQuery(() => call('access.status'), []);
  const accounts = useQuery(() => (team.data?.team ? callIfAllowed('access.accounts', {}) : Promise.resolve(null)), [team.data?.team]);
  const linked = new Set(detail.participants.map((p) => p.accountId).filter(Boolean));
  const invitable = (accounts.data ?? []).filter((a) => a.active && !linked.has(a.id));

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => call('meetings.addParticipant', { meetingId: detail.meeting.id, name, attendance, ...(role.trim() ? { role } : {}), ...(email.trim() ? { email: email.trim() } : {}) }));
    if (r) {
      setName('');
      setRole('');
      setEmail('');
      setAttendance('present'); // la présence choisie pour ce participant ne se reporte pas sur le suivant (W3-3)
    }
  };
  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('meetings.addParticipant', { meetingId: detail.meeting.id, accountId }), 'Membre invité — sa copie lui sera remise à la prochaine synchronisation')) setAccountId('');
  };

  return (
    <section className="meetings-block" aria-labelledby="meetings-participants-h">
      <h3 id="meetings-participants-h">Participants</h3>
      <ErrorBanner error={error} />
      {detail.participants.length === 0 ? (
        <p className="muted">Aucun participant renseigné.</p>
      ) : (
        <table className="table meetings-participants">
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
                <td>
                  {p.name} {p.member && <Badge title="Membre de l’équipe invité : la copie en lecture seule de cette réunion lui est remise par synchronisation">Membre</Badge>}
                </td>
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
                  {editable && p.member && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void run(() => call('meetings.updateParticipant', { id: p.id, accountId: null }), 'Invitation retirée — sa copie est retirée à la prochaine synchronisation')}
                      aria-label={`Retirer l’invitation de ${p.name}`}
                    >
                      Retirer l’invitation
                    </Button>
                  )}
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
            <input id="meetings-part-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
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
      {editable && invitable.length > 0 && (
        <form className="meetings-inline-form meetings-invite-form" onSubmit={invite}>
          <div>
            <label htmlFor="meetings-invite-account">Inviter un membre de l’équipe</label>
            <select id="meetings-invite-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Choisir un compte…</option>
              {invitable.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={busy || !accountId}>
            Inviter le membre
          </Button>
          <p className="small muted meetings-invite-note">Le membre reçoit une copie en lecture seule de la réunion à la prochaine synchronisation.</p>
        </form>
      )}
    </section>
  );
}

/** Adresse d'un participant : lue, ajoutée, modifiée ou retirée (champ vide), enregistrée par un bouton explicite. */
function ParticipantEmail({ participant: p, editable, busy, onSave }: { participant: Participant; editable: boolean; busy: boolean; onSave: (value: string | null) => Promise<unknown> }) {
  const [value, setValue] = useState(p.email ?? '');
  const [prev, setPrev] = useState(p.email ?? '');
  // Adresse changée ailleurs (autre poste, autre écran) : le champ suit la donnée.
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
        <Button size="sm" type="submit" disabled={busy} aria-label={`Enregistrer l’adresse de ${p.name}`}>
          Enregistrer
        </Button>
      )}
    </form>
  );
}
