/** Demandes d'entrée : à répondre d'abord, après avoir comparé les mots de contrôle avec la personne. */
import type { TeamActiveView, TeamRequestView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../components/ui';
import type { Runner } from '../../components/use-runner';
import { ControlWord } from './ControlWord';
import { agoText } from './team-texts';
import { useTeamRunner } from './use-team';

const COMPARE_MINE = 'Comparez ces mots avec ceux de votre autre ordinateur.';
const COMPARE = 'Appelez cette personne et comparez ces mots.';

/** Une demande de la personne elle-même, pour son second ordinateur : elle est seule devant ses deux écrans. */
const isMine = (team: TeamActiveView, r: TeamRequestView): boolean => team.members.some((m) => m.me && m.id === r.forMemberId);

export const requestTitle = (team: TeamActiveView, r: TeamRequestView): string =>
  isMine(team, r) ? 'Votre autre ordinateur demande à entrer' : r.forMemberId === null ? `${r.name} demande à entrer` : `${r.name} ajoute un ordinateur`;

function Actions({ team, request: r, first, runner }: { team: TeamActiveView; request: TeamRequestView; first: boolean; runner: Runner }) {
  const accept = async () => {
    const ok = await askConfirm({
      title: 'Les mots sont-ils les mêmes ?',
      message: `${isMine(team, r) ? 'Votre autre ordinateur doit afficher' : `${r.name} doit lire sur son écran`} : ${r.controlWord}. Si un mot diffère, revenez et refusez la demande : quelqu’un d’autre se sert du code.`,
      confirmLabel: 'Oui, faire entrer',
      cancelLabel: 'Revenir',
      danger: false,
    });
    if (ok) await runner.run(() => call('team.answerRequest', { requestId: r.id, accept: true }), r.forMemberId === null ? `${r.name} est dans l’équipe` : `« ${r.deviceLabel} » est ajouté`);
  };
  const refuse = async () => {
    const ok = await askConfirm({
      title: 'Refuser cette demande ?',
      message: 'Le code ne servira plus. Pour réessayer, il faudra une nouvelle invitation.',
      confirmLabel: 'Refuser',
      cancelLabel: 'Attendre',
    });
    if (ok) await runner.run(() => call('team.answerRequest', { requestId: r.id, accept: false }), 'Demande refusée');
  };
  return (
    <div className="team-request-actions">
      <Button variant={first ? 'primary' : 'secondary'} disabled={runner.busy} onClick={() => void accept()} aria-label={`Faire entrer ${r.name}`}>
        Faire entrer…
      </Button>
      <Button disabled={runner.busy} onClick={() => void refuse()} aria-label={`Refuser ${r.name}`}>
        Refuser…
      </Button>
    </div>
  );
}

export function RequestsPart({ team }: { team: TeamActiveView }) {
  const runner = useTeamRunner();
  const { requests } = team;
  const from = (r: TeamRequestView) => `Depuis « ${r.deviceLabel} », ${agoText(r.askedAt)}.`;
  return (
    <>
      {/* Toujours là : une demande qui arrive pendant que la page est ouverte se dit à voix haute. */}
      <p className="sr-only" role="status">
        {requests.map((r) => `${requestTitle(team, r)}.`).join(' ')}
      </p>
      <ErrorBanner error={runner.error} />
      {requests.length > 0 && (
        <section className="team-requests" aria-label="Demandes d’entrée">
          {requests.length === 1 ? (
            requests.map((r) => (
              <article key={r.id} className="card team-request" data-request={r.name}>
                <div>
                  <h2>{requestTitle(team, r)}</h2>
                  <p className="muted small">
                    {from(r)} {isMine(team, r) ? COMPARE_MINE : COMPARE}
                  </p>
                </div>
                <ControlWord word={r.controlWord} />
                <Actions team={team} request={r} first runner={runner} />
              </article>
            ))
          ) : (
            // Plusieurs : une seule carte, la consigne une fois, une ligne par demande ; les onglets restent visibles.
            <article className="card team-request-many">
              <h2>{requests.length} demandes d’entrée</h2>
              {requests.some((r) => !isMine(team, r)) && <p className="muted small">Appelez chaque personne et comparez ces mots avec elle.</p>}
              <ul className="team-list">
                {requests.map((r, i) => (
                  <li key={r.id} className="team-row" data-request={r.name}>
                    <div className="team-row-main">
                      <span className="team-row-title">{r.forMemberId === null ? r.name : requestTitle(team, r)}</span>
                      <span className="muted small">
                        {from(r)}
                        {isMine(team, r) && ` ${COMPARE_MINE}`}
                      </span>
                    </div>
                    <ControlWord word={r.controlWord} />
                    <Actions team={team} request={r} first={i === 0} runner={runner} />
                  </li>
                ))}
              </ul>
            </article>
          )}
        </section>
      )}
    </>
  );
}
