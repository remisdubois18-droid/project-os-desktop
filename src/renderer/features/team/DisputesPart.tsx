/** Des administrateurs se sont retirés l'un l'autre sans le savoir : toute l'équipe le voit, un autre administrateur choisit qui part (D-545). */
import type { TeamActiveView, TeamDisputeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../components/ui';
import { afterChoice, disputeAdvice, disputeTitle, hasChosen, removalLine } from './dispute-texts';
import { KEEPS_RECEIVED, ofPerson } from './team-texts';
import { useTeamRunner } from './use-team';

export function DisputesPart({ team }: { team: TeamActiveView }) {
  const runner = useTeamRunner();
  if (team.disputes.length === 0) return <ErrorBanner error={runner.error} />;
  const settle = async (party: TeamDisputeView['parties'][number]) => {
    const { name, memberId, device } = party;
    const ok = await askConfirm({
      title: device ? `Retirer « ${device.label} » ${ofPerson(name)} ?` : `Retirer ${name} de l’équipe ?`,
      message: `Votre choix ne se reprend pas. ${KEEPS_RECEIVED}`,
      confirmLabel: device ? 'Retirer cet ordinateur' : 'Retirer de l’équipe',
      cancelLabel: 'Annuler',
    });
    if (ok) await runner.run(() => (device ? call('team.removeDevice', { deviceId: device.id }) : call('team.removeMember', { memberId })), (after) => afterChoice(after, party));
  };
  return (
    <section className="team-requests" aria-label="Retraits à départager">
      <ErrorBanner error={runner.error} />
      {team.disputes.map((d) => (
        <article key={d.parties.map((p) => p.memberId).join(' ')} className="card team-request team-dispute" data-dispute={d.parties.map((p) => p.name).join(', ')}>
          <div>
            <h2>{disputeTitle(team, d)}</h2>
            <ul className="muted small">
              {d.removals.map((r) => (
                <li key={`${r.by.memberId} ${r.target.memberId} ${r.device?.id ?? ''} ${r.at}`}>{removalLine(r)}</li>
              ))}
            </ul>
            {disputeAdvice(team, d).map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
          {d.canSettle && (
            <div className="team-request-actions">
              {d.parties.map((p) => (
                <Button key={p.memberId} disabled={runner.busy || hasChosen(team, d, p)} onClick={() => void settle(p)}>
                  {p.device ? `Retirer « ${p.device.label} » ${ofPerson(p.name)}…` : `Retirer ${p.name}…`}
                </Button>
              ))}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
