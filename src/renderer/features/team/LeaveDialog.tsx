/** Quitter l'équipe, ou en retirer quelqu'un (D-548) : d'abord qui reprend ses projets, puis le départ. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamMemberView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useLockGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { askAdminNote, leavingLines, nobodyNote, notYetReceived, successorsOf, toHandOver, unsentLine, waitLines } from './leave-texts';
import { stay, useTeamRunner } from './use-team';

const NOBODY = 'nobody';

export function LeaveDialog({ team, member, onClose }: { team: TeamActiveView; member: TeamMemberView; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  // Chaque nomination change la liste relue : les questions posées restent celles de l'ouverture.
  const [projects] = useState(() => toHandOver(team.projects, member.id));
  const [chosen, setChosen] = useState<Readonly<Record<string, string>>>({});
  /** Pourquoi il vaut mieux attendre ; les nominations sont faites. */
  const [wait, setWait] = useState<string[] | null>(() => {
    const waiting = notYetReceived(team.projects, member.id);
    return !member.me && projects.length === 0 && waiting.length > 0 ? waitLines(member.name, waiting) : null;
  });
  const asked = projects.filter((p) => p.canNameOwners);
  useLockGuard(Object.keys(chosen).length > 0 && wait === null, 'refuse');

  /** Ce qui manquerait à l'équipe si la personne partait maintenant ; `null` : rien. */
  const missing = async (): Promise<string[] | null> => {
    if (member.me) {
      const { toSend, problem, running, filesLeft = false } = await call('team.exchangeNow');
      return toSend > 0 || problem !== null || running || filesLeft ? [unsentLine(toSend, filesLeft, problem?.message ?? null), 'Si vous partez maintenant, l’équipe risque de ne pas tout recevoir.'] : null;
    }
    const now = await call('team.overview');
    const waiting = now.kind === 'active' ? notYetReceived(now.projects, member.id) : [];
    return waiting.length > 0 ? waitLines(member.name, waiting) : null;
  };
  const leave = async (anyway: boolean) => {
    const gone = await runner.run(
      async () => {
        if (!anyway) {
          for (const p of asked) if (chosen[p.id] !== NOBODY) await call('team.setAccess', { projectId: p.id, memberId: chosen[p.id]!, access: { kind: 'owner' } });
          const lines = await missing();
          if (lines !== null) {
            setWait(lines);
            return false;
          }
        }
        await call('team.removeMember', { memberId: member.id });
        return true;
      },
      (done) => (!done ? '' : member.me ? 'Vous avez quitté l’équipe' : `${member.name} ne fait plus partie de l’équipe`),
    );
    if (gone) onClose();
  };
  const close = runner.busy ? stay : onClose;

  if (wait !== null)
    return (
      // Une autre fenêtre pour React : elle prend le focus et se lit à voix haute.
      <Modal
        key="wait"
        title={member.me ? 'Attendez avant de partir' : `Attendez avant de retirer ${member.name}`}
        onClose={close}
        footer={
          <>
            <Button variant="primary" disabled={runner.busy} onClick={onClose} data-autofocus>
              {member.me ? 'Rester pour le moment' : 'Attendre'}
            </Button>
            <Button variant="danger" disabled={runner.busy} onClick={() => void leave(true)}>
              {member.me ? 'Quitter quand même' : 'Retirer quand même'}
            </Button>
          </>
        }
      >
        <div className="team-leave">
          <ErrorBanner error={runner.error} />
          {asked.some((p) => chosen[p.id] !== NOBODY) && <p>Les personnes choisies sont maintenant responsables.</p>}
          {wait.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </Modal>
    );

  const successors = successorsOf(team, member);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void leave(false);
  };
  return (
    <Modal
      title={member.me ? 'Quitter l’équipe ?' : `Retirer ${member.name} de l’équipe ?`}
      onClose={close}
      footer={
        <>
          <Button disabled={runner.busy} onClick={onClose} {...(asked.length === 0 && { 'data-autofocus': true })}>
            {member.me ? 'Rester' : 'Garder'}
          </Button>
          <Button variant="danger" type="submit" form={id} disabled={runner.busy || asked.some((p) => !chosen[p.id])}>
            {member.me ? 'Quitter l’équipe' : 'Retirer de l’équipe'}
          </Button>
        </>
      }
    >
      <form id={id} className="team-leave" onSubmit={submit}>
        <ErrorBanner error={runner.error} />
        {leavingLines(member).map((line) => (
          <p key={line}>{line}</p>
        ))}
        {asked.length > 0 && (
          <fieldset className="team-access" disabled={runner.busy}>
            <legend>Ces projets n’auront plus de responsable. Qui reprend ?</legend>
            {asked.map((p) => (
              <div key={p.id} className="team-leave-row" data-hand-over={p.name}>
                <label htmlFor={`${id}-${p.id}`}>{p.name}</label>
                <select id={`${id}-${p.id}`} value={chosen[p.id] ?? ''} onChange={(e) => setChosen({ ...chosen, [p.id]: e.target.value })}>
                  <option value="" disabled>
                    Choisir une réponse
                  </option>
                  {successors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.me ? `${m.name} (vous)` : m.name}
                    </option>
                  ))}
                  <option value={NOBODY}>Personne pour le moment</option>
                </select>
                {chosen[p.id] === NOBODY && <span className="muted small">{nobodyNote(p, member.id)}</span>}
              </div>
            ))}
          </fieldset>
        )}
        {asked.length < projects.length && (
          <>
            <p>Ces projets n’auront plus de responsable, et vous ne pouvez pas en nommer un :</p>
            <ul>
              {projects.filter((p) => !p.canNameOwners).map((p) => (
                <li key={p.id}>{p.name}</li>
              ))}
            </ul>
            <p>{askAdminNote(team)}</p>
          </>
        )}
        <p className="muted small" role="status">
          {runner.busy && member.me ? 'Vos dernières modifications partent d’abord. Cela peut durer une minute.' : ''}
        </p>
      </form>
    </Modal>
  );
}
