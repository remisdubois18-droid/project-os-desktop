/** Deux ordinateurs d'une même personne se sont retirés l'un l'autre : tous sont sortis, un administrateur dit lequel est perdu ou volé. */
import type { TeamActiveView, TeamDeviceConflictView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../components/ui';
import { conflictSheetNote } from './sheet-texts';
import { useTeamRunner } from './use-team';

export function ConflictsPart({ team }: { team: TeamActiveView }) {
  const runner = useTeamRunner();
  if (team.conflicts.length === 0) return <ErrorBanner error={runner.error} />;
  const settle = async (c: TeamDeviceConflictView, lost: { id: string; label: string }) => {
    const ok = await askConfirm({
      title: `« ${lost.label} » est-il l’ordinateur perdu ?`,
      message: `Il ne reviendra plus dans l’équipe. Le travail fait sur l’autre ordinateur de ${c.memberName} reviendra. Vérifiez de vive voix avec cette personne.`,
      confirmLabel: 'Oui, c’est lui',
      cancelLabel: 'Revenir',
    });
    if (ok) await runner.run(() => call('team.removeDevice', { deviceId: lost.id }), `« ${lost.label} » est retiré`);
  };
  return (
    <section className="team-requests" aria-label="Ordinateurs à départager">
      <ErrorBanner error={runner.error} />
      {team.conflicts.map((c) => (
        <article key={c.memberId} className="card team-request" data-conflict={c.memberName}>
          <div>
            <h2>Quel ordinateur de {c.memberName} est perdu ou volé ?</h2>
            <p className="muted small">Ces ordinateurs se sont retirés l’un l’autre de l’équipe. Aucun n’échange plus avant votre réponse.{conflictSheetNote(c)}</p>
          </div>
          <div className="team-request-actions">
            {c.devices.map((d) => (
              <Button key={d.id} disabled={runner.busy} onClick={() => void settle(c, d)}>
                {d.label}…
              </Button>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
