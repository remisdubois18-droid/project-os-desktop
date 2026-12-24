/** Demandes d'entrée : à répondre d'abord, après avoir comparé les mots de contrôle avec la personne. */
import { useState } from 'react';
import type { TeamActiveView, TeamRequestView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../components/ui';
import { ControlWord } from './ControlWord';
import { MemberProjects } from './MemberProjects';
import { agoText } from './team-texts';
import { useTeamRunner } from './use-team';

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
  const accept = async (r: TeamRequestView) => {
    const ok = await askConfirm({
      title: 'Les mots sont-ils les mêmes ?',
      message: `${r.name} doit lire sur son écran : ${r.controlWord}. Si un mot est différent, ne faites pas entrer : quelqu’un d’autre se sert peut-être du code.`,
      confirmLabel: 'Oui, faire entrer',
      cancelLabel: 'Revenir',
      danger: false,
    });
    if (!ok) return;
    const known = new Set(team.members.map((m) => m.id));
    const now = await runner.run(() => call('team.answerRequest', { requestId: r.id, accept: true }), r.forMemberId === null ? `${r.name} est dans l’équipe` : `« ${r.deviceLabel} » est ajouté`);
    // Décidé maintenant : sans projet à ouvrir, la fenêtre ne doit pas paraître plus tard, au premier partage.
    if (now?.kind === 'active' && r.forMemberId === null && now.projects.some((p) => p.canManage)) setEntered(now.members.find((m) => m.name === r.name && !known.has(m.id))?.id ?? null);
  };
  const refuse = async (r: TeamRequestView) => {
    const ok = await askConfirm({
      title: 'Refuser cette demande ?',
      message: 'Le code ne servira plus. Pour réessayer, il faudra une nouvelle invitation.',
      confirmLabel: 'Refuser',
      cancelLabel: 'Attendre',
    });
    if (ok) await runner.run(() => call('team.answerRequest', { requestId: r.id, accept: false }), 'Demande refusée');
  };
  return (
    <>
      {team.requests.length === 0 ? (
        <ErrorBanner error={runner.error} />
      ) : (
        <section className="team-requests" aria-label="Demandes d’entrée">
          <ErrorBanner error={runner.error} />
          {team.requests.map((r) => (
            <article key={r.id} className="card team-request" data-request={r.name}>
              <div>
                <h2>{r.forMemberId === null ? `${r.name} demande à entrer` : `${r.name} ajoute un ordinateur`}</h2>
                <p className="muted small">
                  Depuis « {r.deviceLabel} », {agoText(r.askedAt)}. {team.members.some((m) => m.me && m.id === r.forMemberId) ? 'Comparez ces mots avec ceux de votre autre ordinateur.' : 'Appelez cette personne et comparez ces mots.'}
                </p>
              </div>
              <ControlWord word={r.controlWord} />
              <div className="team-request-actions">
                <Button disabled={runner.busy} onClick={() => void accept(r)} aria-label={`Faire entrer ${r.name}`}>
                  Faire entrer…
                </Button>
                <Button variant="ghost" disabled={runner.busy} onClick={() => void refuse(r)} aria-label={`Refuser ${r.name}`}>
                  Refuser…
                </Button>
              </div>
            </article>
          ))}
        </section>
      )}
      {newcomer && <MemberProjects team={team} member={newcomer} onClose={closeProjects} />}
    </>
  );
}
