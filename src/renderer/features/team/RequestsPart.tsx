/** Demandes d'entrée : à répondre d'abord, après avoir comparé les mots de contrôle avec la personne. */
import { useState } from 'react';
import type { TeamActiveView, TeamRequestView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../components/ui';
import type { Runner } from '../../components/use-runner';
import { ControlWord } from './ControlWord';
import { MemberProjects } from './MemberProjects';
import { agoText } from './team-texts';
import { useTeamRunner } from './use-team';

const COMPARE_MINE = 'Comparez ces mots avec ceux de votre autre ordinateur.';
const COMPARE = 'Appelez cette personne et comparez ces mots.';

/** Une demande de la personne elle-même, pour son second ordinateur : elle est seule devant ses deux écrans. */
const isMine = (team: TeamActiveView, r: TeamRequestView): boolean => team.members.some((m) => m.me && m.id === r.forMemberId);

export const requestTitle = (team: TeamActiveView, r: TeamRequestView): string =>
  isMine(team, r) ? 'Votre autre ordinateur demande à entrer' : r.forMemberId === null ? `${r.name} demande à entrer` : `${r.name} ajoute un ordinateur`;

function Actions({ team, request: r, first, runner, onEntered }: { team: TeamActiveView; request: TeamRequestView; first: boolean; runner: Runner; onEntered: (memberId: string | null) => void }) {
  const accept = async () => {
    const ok = await askConfirm({
      title: 'Les mots sont-ils les mêmes ?',
      message: `${isMine(team, r) ? 'Votre autre ordinateur doit afficher' : `${r.name} doit lire sur son écran`} : ${r.controlWord}. Si un mot diffère, revenez et refusez la demande : quelqu’un d’autre se sert du code.`,
      confirmLabel: 'Oui, faire entrer',
      cancelLabel: 'Revenir',
      danger: false,
    });
    if (!ok) return;
    const known = new Set(team.members.map((m) => m.id));
    const now = await runner.run(() => call('team.answerRequest', { requestId: r.id, accept: true }), r.forMemberId === null ? `${r.name} est dans l’équipe` : `« ${r.deviceLabel} » est ajouté`);
    // Décidé maintenant : sans projet à ouvrir, la fenêtre ne doit pas paraître plus tard, au premier partage.
    if (now?.kind === 'active' && r.forMemberId === null && now.projects.some((p) => p.canManage)) onEntered(now.members.find((m) => m.name === r.name && !known.has(m.id))?.id ?? null);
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
  /** Personne qui vient d'entrer : ses projets s'ouvrent dans la foulée. */
  const [entered, setEntered] = useState<string | null>(null);
  const newcomer = team.members.find((m) => m.id === entered);
  const closeProjects = () => {
    setEntered(null);
    // « Faire entrer… » n'est plus là pour reprendre le focus : l'onglet ouvert, « Membres » au départ.
    document.querySelector<HTMLElement>('.team-page [role="tab"][aria-selected="true"]')?.focus();
  };
  const { requests } = team;
  const one = requests.length === 1 ? requests[0]! : null;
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
          {/* La même carte pour une ou plusieurs : une demande qui arrive ne déplace ni la place au clavier, ni les boutons des autres. */}
          <article className={`card team-request-many${one ? ' is-one' : ''}`}>
            <h2>{one ? requestTitle(team, one) : `${requests.length} demandes d’entrée`}</h2>
            {requests.some((r) => !isMine(team, r)) && <p className="muted small">{one ? COMPARE : 'Appelez chaque personne et comparez ces mots avec elle.'}</p>}
            <ul className="team-list">
              {requests.map((r, i) => (
                <li key={r.id} className="team-row" data-request={r.name}>
                  <div className="team-row-main">
                    {!one && <span className="team-row-title">{r.forMemberId === null ? r.name : requestTitle(team, r)}</span>}
                    <span className="muted small">
                      {from(r)}
                      {isMine(team, r) && ` ${COMPARE_MINE}`}
                    </span>
                  </div>
                  <ControlWord word={r.controlWord} />
                  <Actions team={team} request={r} first={i === 0} runner={runner} onEntered={setEntered} />
                </li>
              ))}
            </ul>
          </article>
        </section>
      )}
      {newcomer && <MemberProjects team={team} member={newcomer} onClose={closeProjects} />}
    </>
  );
}
