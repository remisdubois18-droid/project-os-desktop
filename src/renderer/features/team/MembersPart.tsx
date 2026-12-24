/** Onglet « Membres » : qui est dans l'équipe, avec quels ordinateurs, et les invitations encore ouvertes. */
import { useEffect, useState } from 'react';
import type { TeamActiveView, TeamDeviceView, TeamExchangeView, TeamMemberView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Avatar } from '../../components/Avatar';
import { askConfirm } from '../../components/confirm-dialog';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { Sign } from '../../components/icons';
import { plural } from '../../components/text';
import { formatDayOf } from '../../components/dates';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import type { Runner } from '../../components/use-runner';
import { InviteDialog } from './InviteDialog';
import { MemberProjects } from './MemberProjects';
import { PresenceSetting } from './Presence';
import { byPerson, refreshPresence, usePresence, type PresentPerson } from './presence-store';
import { CancelSheetDialog, MySheet } from './SheetPart';
import { ADMIN_CAN, agoText, closeQuestion, cutQuestion, hasLeft, KEEPS_RECEIVED, lastSeenOf, ofPerson, presentText, projectsText, sortMembers } from './team-texts';
import { useTeamRunner } from './use-team';

function Devices({ team, member, runner }: { team: TeamActiveView; member: TeamMemberView; runner: Runner }) {
  const remove = async (d: TeamDeviceView) => {
    const ok = await askConfirm({
      title: `Retirer « ${d.label} » ?`,
      message: `Cet ordinateur n’échangera plus avec l’équipe. ${d.here ? 'Ce qui a déjà été reçu reste ici.' : 'Ce qu’il a déjà reçu y reste.'}`,
      confirmLabel: 'Retirer cet ordinateur',
      cancelLabel: 'Garder',
    });
    if (ok) await runner.run(() => call('team.removeDevice', { deviceId: d.id }), `« ${d.label} » est retiré`);
  };
  const removeForGood = async (d: TeamMemberView['cutDevices'][number]) => {
    if (await askConfirm(cutQuestion(member.name, d.label))) await runner.run(() => call('team.removeDevice', { deviceId: d.id }), `« ${d.label} » est retiré pour de bon`);
  };
  const cut = team.admin ? member.cutDevices : [];
  if (member.devices.length + cut.length === 0) return null;
  return (
    <details className="team-devices">
      <summary>{member.devices.length > 0 ? plural(member.devices.length, 'ordinateur', 'ordinateurs') : 'Ordinateurs sortis'}</summary>
      <ul>
        {member.devices.map((d) => (
          <li key={d.id}>
            <span>
              {d.label}
              {d.here && <span className="muted"> (celui-ci)</span>}
            </span>
            <span className="muted small">{d.here ? '' : d.lastSeenAt === null ? 'Pas encore d’échange' : `Vu ${agoText(d.lastSeenAt)}`}</span>
            {/* Retirer son propre dernier ordinateur, c'est quitter l'équipe : ce geste est dans le menu. */}
            {(member.me ? member.devices.length > 1 && team.relink === null : team.admin) && (
              <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void remove(d)} aria-label={`Retirer l’ordinateur ${d.label}`}>
                Retirer…
              </Button>
            )}
          </li>
        ))}
        {cut.map((d) => (
          <li key={d.id}>
            <span>{d.label}</span>
            <span className="muted small">Sorti par un autre ordinateur {ofPerson(member.name)}</span>
            <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void removeForGood(d)} aria-label={`Retirer pour de bon l’ordinateur ${d.label}`}>
              Retirer pour de bon…
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function MemberRow({ team, member, place, present, runner, onAddDevice, onProjects, onClose }: { team: TeamActiveView; member: TeamMemberView; place: TeamExchangeView['place']; present: PresentPerson | undefined; runner: Runner; onAddDevice: () => void; onProjects: () => void; onClose: () => void }) {
  /** Ses propres gestes, sauf si cet ordinateur reste à relier. */
  const mine = member.me && team.relink === null;
  /** Ses ordinateurs se sont retirés l'un l'autre : la question est en tête de page. */
  const conflict = team.conflicts.some((c) => c.memberId === member.id);
  /** A quitté l'équipe : à retirer, ou à qui redonner un code. */
  const gone = hasLeft(team, member);
  // Un administrateur sans ordinateur ne peut plus rien décider : il ne compte pas.
  const lastAdmin = member.admin && !team.members.some((m) => m.id !== member.id && m.admin && m.devices.length > 0);
  const why = 'Nommez d’abord un autre administrateur.';
  /** Feuille de secours d'un collègue : elle se voit, et s'annule. */
  const theirs = team.admin && !member.me ? member.sheet : null;
  const [cancelling, setCancelling] = useState(false);
  const setAdmin = async () => {
    const giving = !member.admin;
    const ok = await askConfirm({
      title: giving ? `Nommer ${member.name} administrateur ?` : `Retirer ce rôle à ${member.name} ?`,
      message: giving ? ADMIN_CAN : 'Les projets partagés et leurs accès ne changent pas.',
      confirmLabel: giving ? 'Nommer administrateur' : 'Retirer le rôle',
      cancelLabel: 'Annuler',
      danger: !giving,
    });
    if (ok) await runner.run(() => call('team.setAdmin', { memberId: member.id, admin: giving }));
  };
  const remove = async () => {
    const ok = await askConfirm({
      title: member.me ? 'Quitter l’équipe ?' : `Retirer ${member.name} de l’équipe ?`,
      message: member.me
        ? `Plus rien ne s’échangera avec l’équipe. ${member.devices.length > 1 ? `Vos ${member.devices.length} ordinateurs en sortent. ` : ''}Les projets déjà reçus restent sur cet ordinateur. Pour revenir, il faudra une nouvelle invitation.`
        : `Plus rien ne lui sera envoyé. ${KEEPS_RECEIVED} Pour revenir, il lui faudra une nouvelle invitation.`,
      confirmLabel: member.me ? 'Quitter l’équipe' : 'Retirer de l’équipe',
      cancelLabel: member.me ? 'Rester' : 'Garder',
    });
    if (ok) await runner.run(() => call('team.removeMember', { memberId: member.id }), member.me ? 'Vous avez quitté l’équipe' : `${member.name} ne fait plus partie de l’équipe`);
  };
  const entries: MenuEntry[] = [
    // Les siens se lisent dans « Projets partagés ».
    ...(!member.me && (team.admin || team.projects.some((p) => p.canManage))
      ? [{ key: 'projects', label: 'Ses projets…', onSelect: onProjects, ...(team.projects.length === 0 ? { disabled: 'Partagez d’abord un projet.' } : {}) }]
      : []),
    ...(team.admin || mine ? [{ key: 'device', label: 'Ajouter un ordinateur…', onSelect: onAddDevice }] : []),
    ...(team.admin
      ? [
          ...(member.me || (gone && !member.admin) ? [] : [{ key: 'admin', label: member.admin ? 'Retirer le rôle d’administrateur…' : 'Nommer administrateur…', onSelect: () => void setAdmin() }]),
          ...(theirs ? [{ key: 'sheet', label: 'Annuler sa feuille de secours…', onSelect: () => setCancelling(true) }] : []),
        ]
      : []),
    // Seul ordinateur de l'équipe : il n'y a personne à quitter, elle se ferme.
    ...(mine && team.closable
      ? [{ key: 'close', label: 'Fermer cette équipe…', onSelect: onClose, separatorBefore: true }]
      : team.admin || mine
        ? [{ key: 'remove', label: member.me ? 'Quitter l’équipe…' : 'Retirer de l’équipe…', onSelect: () => void remove(), separatorBefore: true, ...(lastAdmin ? { disabled: why } : {}) }]
        : []),
  ];
  const seen = lastSeenOf(member);
  return (
    <li className="team-row" data-member={member.name}>
      <Avatar name={member.name} />
      <div className="team-row-main">
        <span className="team-row-title">
          {member.name} {member.me && <Badge tone="info">Vous</Badge>} {member.admin && <Badge>Administrateur</Badge>}
        </span>
        <span className="muted small">
          {conflict ? 'Ordinateurs à départager' : gone ? 'Plus d’ordinateur dans l’équipe' : projectsText(team, member)}
          {!member.me && !gone && !conflict && present && (
            <>
              {' · '}
              <strong className="team-here">{presentText(present, team.projects)}</strong>
            </>
          )}
          {!member.me && !gone && !conflict && !present && ` · ${seen === null ? 'pas encore d’échange' : `vu ${agoText(seen)}`}`}
        </span>
        {theirs && <span className="muted small">Feuille de secours imprimée le {formatDayOf(theirs.printedAt)}</span>}
      </div>
      {!conflict && <Devices team={team} member={member} runner={runner} />}
      {entries.length > 0 ? <MenuButton floating bare label={<Sign kind="more" />} ariaLabel={`Gestes pour ${member.name}`} entries={entries} /> : <span className="team-row-end" />}
      {mine && team.admin && <MySheet me={member} place={place} />}
      {cancelling && theirs && <CancelSheetDialog sheet={theirs} colleague={member.name} onClose={() => setCancelling(false)} />}
    </li>
  );
}

export function MembersPart({ team, place, toCheck }: { team: TeamActiveView; place: TeamExchangeView['place']; toCheck: number }) {
  const runner = useTeamRunner();
  const [inviting, setInviting] = useState<{ member: TeamMemberView | null } | null>(null);
  const [showing, setShowing] = useState<string | null>(null);
  const shown = team.members.find((m) => m.id === showing);
  // Personne retirée entre-temps : la fenêtre ne doit pas revenir seule.
  if (showing !== null && !shown) setShowing(null);
  const present = byPerson(usePresence().present);
  useEffect(refreshPresence, []);
  const cancel = async (id: string, name: string) => {
    const ok = await askConfirm({
      title: 'Annuler cette invitation ?',
      message: `Le code donné à ${name} ne servira plus.`,
      confirmLabel: 'Annuler l’invitation',
      cancelLabel: 'Garder',
    });
    if (ok) await runner.run(() => call('team.cancelInvitation', { invitationId: id }), 'Invitation annulée');
  };
  const close = async () => {
    if (await askConfirm(closeQuestion(team, place, toCheck))) await runner.run(() => call('team.close'), 'Équipe fermée');
  };
  return (
    <>
      <div className="team-part-head">
        <h2>{plural(team.members.length, 'personne', 'personnes')}</h2>
        {team.admin && (
          <Button variant={team.requests.length > 0 ? undefined : 'primary'} onClick={() => setInviting({ member: null })}>
            Inviter une personne…
          </Button>
        )}
      </div>
      <ErrorBanner error={runner.error} />
      <ul className="team-list">
        {sortMembers(team.members).map((m) => (
          <MemberRow key={m.id} team={team} member={m} place={place} present={present.find((p) => p.memberId === m.id)} runner={runner} onAddDevice={() => setInviting({ member: m })} onProjects={() => setShowing(m.id)} onClose={() => void close()} />
        ))}
      </ul>
      {team.invitations.length > 0 && (
        <section aria-label="Invitations en attente">
          <h3>Invitations en attente</h3>
          <ul className="team-list">
            {team.invitations.map((i) => (
              <li key={i.id} className="team-row" data-invitation={i.name}>
                <Avatar name={i.name} />
                <div className="team-row-main">
                  <span className="team-row-title">{i.name}</span>
                  <span className="muted small">
                    {i.forMemberId === null ? '' : 'Ordinateur à ajouter · '}Code valable jusqu’au {formatDateTime(i.expiresAt)}
                  </span>
                </div>
                <Button size="sm" disabled={runner.busy} onClick={() => void cancel(i.id, i.name)} aria-label={`Annuler l’invitation ${ofPerson(i.name)}`}>
                  Annuler…
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {team.members.length > 1 ? <PresenceSetting /> : <p className="muted">Personne d’autre pour le moment. Invitez une personne, puis partagez un projet avec elle.</p>}
      {shown && <MemberProjects key={shown.id} team={team} member={shown} onClose={() => setShowing(null)} />}
      {inviting && <InviteDialog team={team} place={place} member={inviting.member} onClose={() => setInviting(null)} />}
    </>
  );
}
