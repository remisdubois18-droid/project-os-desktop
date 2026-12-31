/** Partage d'un projet : le partager, puis dire qui peut quoi. Même contenu dans la page Équipe et dans la Fiche projet. */
import { Fragment, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { TeamActiveView, TeamMemberView, TeamProjectView } from '../../../core/contracts/api/team';
import type { TeamAccess } from '../../../core/contracts/team';
import { besideBridge } from '../../api/beside';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { TakeOverNotice } from '../../components/TakeOver';
import { Avatar } from '../../components/Avatar';
import { askConfirm } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { ProjectPresence } from './Presence';
import { COPY_APART, orphanNote, takeCopyQuestion } from './project-texts';
import { accessChoices, accessIn, accessKey, accessLabel, accessOf, accessQuestion, canChangeAccess, hasLeft, NO_ACCESS, ofPerson, profileLines, rightsLines, sharedWithText, sortMembers } from './team-texts';
import { closeAsking, PAGE_EVERY_MS, useReread, stay, useTeamRunner } from './use-team';

/** Au clavier, une liste fermée changerait de valeur à chaque touche, donc enregistrerait à chaque flèche : elle s'ouvre, on parcourt, Entrée valide. */
function openList(e: KeyboardEvent<HTMLSelectElement>): void {
  if (e.ctrlKey || e.altKey || e.metaKey || !(['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key) || /^\p{L}$/u.test(e.key))) return;
  e.preventDefault();
  e.currentTarget.showPicker();
}

/** Ce que permet un accès, sous le nom de la personne. */
function AccessLines({ team, access }: { team: TeamActiveView; access: TeamAccess }) {
  const profile = access.kind === 'profile' ? team.profiles.find((p) => p.id === access.profileId) : undefined;
  return profile ? <small className="muted">{profileLines(profile.cells).join(' · ')}</small> : null;
}

export function AccessSelect({ team, label, describedBy, value, owners = true, onChange }: { team: TeamActiveView; label: string; describedBy?: string; value: TeamAccess; owners?: boolean; onChange: (a: TeamAccess) => void }) {
  const choices = accessChoices(team).filter((c) => owners || c.value !== 'owner');
  const key = accessKey(value);
  return (
    <select aria-label={label} aria-describedby={describedBy} value={key} onKeyDown={openList} onChange={(e) => onChange(accessOf(e.target.value))}>
      {/* Profil pas encore reçu ici : montré tel quel, jamais remplacé par un autre. */}
      {!choices.some((c) => c.value === key) && <option value={key}>{accessLabel(value, team)}</option>}
      {choices.map((c) => (
        <option key={c.value} value={c.value}>
          {c.label}
        </option>
      ))}
    </select>
  );
}

export function ShareDialog({ team, project, onClose }: { team: TeamActiveView; project: { id: string; name: string } | null; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const list = useQuery(() => (project ? Promise.resolve([]) : call('projects.list')), []);
  const [chosen, setChosen] = useState('');
  const [access, setAccess] = useState<Readonly<Record<string, TeamAccess>>>({});
  const changed = chosen !== '' || Object.values(access).some((a) => a.kind !== 'none');
  useLockGuard(changed, 'refuse');
  const leave = closeAsking(changed, onClose);
  const shared = new Set(team.projects.map((p) => p.id));
  const candidates = (list.data ?? []).filter((p) => p.status === 'active' && !shared.has(p.id));
  const projectId = project?.id ?? chosen;
  // Une personne partie ne recevrait rien : elle n'est pas proposée.
  const others = sortMembers(team.members).filter((m) => !m.me && !hasLeft(team, m));
  const given = Object.entries(access).flatMap(([memberId, a]) => (a.kind === 'none' ? [] : [{ memberId, access: a }]));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (projectId === '') return;
    if (await runner.run(() => call('team.shareProject', { projectId, access: given }), 'Projet partagé')) onClose();
  };
  const nothing = !project && list.data !== undefined && !list.failed && candidates.length === 0;
  const keys = new Set(others.map((m) => accessKey(access[m.id] ?? NO_ACCESS)));
  const together = keys.size === 1 ? [...keys][0]! : '';
  // Montée une fois la réponse là : le champ du projet garde alors le clavier.
  if (!project && list.data === undefined && !list.failed) return null;
  return (
    <Modal
      title={project ? `Partager « ${project.name} »` : 'Partager un projet'}
      onClose={runner.busy ? stay : leave}
      // `leave` pose la question ; à la fermeture de l'application, un texte tapé est toujours signalé.
      ownQuestion={() => true}
      footer={
        nothing ? (
          <Button onClick={onClose}>Fermer</Button>
        ) : (
          <>
            <Button disabled={runner.busy} onClick={leave}>
              Annuler
            </Button>
            <Button variant="primary" type="submit" form={id} disabled={projectId === '' || runner.busy} data-autofocus={project && others.length === 0 ? true : undefined}>
              Partager ce projet
            </Button>
          </>
        )
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error ?? list.error} />
        {!project && !nothing && (
          <FormField label="Projet" htmlFor={`${id}-project`} required>
            <select id={`${id}-project`} value={chosen} onChange={(e) => setChosen(e.target.value)} data-autofocus>
              <option value="">Choisir un projet</option>
              {candidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {nothing && <p>{list.data?.some((p) => p.status === 'active') ? 'Tous vos projets en cours sont déjà partagés.' : 'Vous n’avez aucun projet en cours à partager. Créez-en un, puis revenez ici.'}</p>}
        {!nothing && (
          <>
            <fieldset className="team-access">
              <legend>Qui peut l’ouvrir ?</legend>
              {others.length === 0 && <p className="muted">Vous êtes seul dans l’équipe pour le moment. Vous pourrez ouvrir le projet à d’autres plus tard.</p>}
              {others.length > 2 && (
                <div className="team-access-row is-all">
                  <span />
                  <strong>Toute l’équipe</strong>
                  <select aria-label="Accès de toute l’équipe" value={together} onChange={(e) => setAccess(Object.fromEntries(others.map((m) => [m.id, accessOf(e.target.value)])))}>
                    {(together === '' || together === 'owner') && <option value={together}>Au cas par cas</option>}
                    {accessChoices(team).filter((c) => c.value !== 'owner').map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {others.map((m) => (
                <div key={m.id} className="team-access-row">
                  <Avatar name={m.name} />
                  <span>
                    {m.name}
                    <AccessLines team={team} access={access[m.id] ?? NO_ACCESS} />
                  </span>
                  <AccessSelect team={team} label={`Accès ${ofPerson(m.name)}`} value={access[m.id] ?? NO_ACCESS} onChange={(a) => setAccess({ ...access, [m.id]: a })} />
                </div>
              ))}
            </fieldset>
            {others.length > 0 && <p className="team-access-reach" role="status">{sharedWithText(given.length)}</p>}
            <p className="muted small">Vous serez responsable du projet et pourrez tout y changer. Chaque personne garde ce qu’elle a reçu, même si vous retirez son accès ensuite.</p>
          </>
        )}
      </form>
    </Modal>
  );
}

/** Qui a accès à un projet ; les réglages s'enregistrent un par un, dès le choix. `here` faux : un administrateur le règle sans l'avoir reçu. `onApart` : la copie d'ici vient de passer sous cet autre identifiant. */
export function ProjectAccess({ team, project, onApart }: { team: TeamActiveView; project: { id: string; name: string; here?: boolean }; onApart?: (projectId: string) => void }) {
  const q = useQuery(() => call('team.project', { projectId: project.id }), [project.id, team.id]);
  useReread(q.reload, PAGE_EVERY_MS);
  const runner = useTeamRunner();
  const [sharing, setSharing] = useState(false);
  const { error } = q;
  const read: TeamProjectView | undefined = q.data?.projectId === project.id ? q.data : undefined;
  // Ordinateur à relier : aucun accès ne se change d'ici.
  const view = read && team.relink !== null ? { ...read, canManage: false, canNameOwners: false } : read;
  // Rangées à l'ouverture, qui a un accès d'abord ; une ligne ne bouge plus ensuite, même quand son accès change.
  const [opened, setOpened] = useState<{ projectId: string; ids: ReadonlySet<string> } | null>(null);
  if (view?.shared && opened?.projectId !== project.id) setOpened({ projectId: project.id, ids: new Set(view.access.filter((a) => a.access.kind !== 'none').map((a) => a.memberId)) });
  if (!view) return error ? <ErrorBanner error={error} /> : <Spinner />;

  if (!view.shared) {
    return (
      <>
        <ErrorBanner error={error} />
        <p>Ce projet n’est pas partagé : rien ne s’échange avec l’équipe.</p>
        {view.canManage && <Button onClick={() => setSharing(true)}>Partager avec l’équipe…</Button>}
        {sharing && <ShareDialog team={team} project={project} onClose={() => setSharing(false)} />}
      </>
    );
  }

  const accessOfMember = (m: TeamMemberView): TeamAccess => accessIn(view, m.id);
  const change = async (m: TeamMemberView, access: TeamAccess) => {
    const question = accessQuestion(m, accessOfMember(m), access);
    if (question && !(await askConfirm(question))) return;
    await runner.run(() => call('team.setAccess', { projectId: project.id, memberId: m.id, access }), `Accès ${ofPerson(m.name)} : ${accessLabel(access, team)}`);
  };
  const stop = async () => {
    const ok = await askConfirm({
      title: `Arrêter de partager « ${project.name} » ?`,
      message: 'Plus rien ne s’échangera pour ce projet. Chacun garde sa copie et la modifie de son côté.',
      confirmLabel: 'Arrêter le partage',
      cancelLabel: 'Continuer le partage',
    });
    if (ok) await runner.run(() => call('team.unshareProject', { projectId: project.id }), 'Le projet n’est plus partagé');
  };
  const takeTeamCopy = async () => {
    if (!(await askConfirm(takeCopyQuestion(project.name)))) return;
    const apart = await runner.run(() => call('team.takeTeamCopy', { projectId: project.id }), (r) => `Votre copie s’appelle maintenant « ${r.name} »`);
    if (apart) onApart?.(apart.projectId);
  };
  const open = team.members.some((m) => m.me && accessOfMember(m).kind !== 'none');
  const visible = sortMembers(team.members).filter((m) => (view.canManage && !hasLeft(team, m)) || accessOfMember(m).kind !== 'none');
  const within = visible.filter((m) => opened?.ids.has(m.id));
  const beyond = visible.filter((m) => !opened?.ids.has(m.id));
  const { mine } = view;
  const orphan = !team.members.some((m) => accessOfMember(m).kind === 'owner' && !hasLeft(team, m));
  return (
    <>
      <ErrorBanner error={runner.error ?? error} />
      {team.projects.some((p) => p.id === project.id && p.notice === 'copy') && (
        <>
          <p>
            {COPY_APART}
            {!open && ' Pour prendre celle de l’équipe, donnez-vous d’abord un accès.'}
          </p>
          {open && !besideBridge() && (
            <Button disabled={runner.busy} onClick={() => void takeTeamCopy()}>
              Prendre celle de l’équipe…
            </Button>
          )}
        </>
      )}
      {orphan && <p className="text-warning">{orphanNote(team, view.canNameOwners)}</p>}
      {!view.canManage && mine && (
        <p>
          <strong>Ce que vous pouvez faire :</strong> {rightsLines((r) => mine[r]).join(' · ')}
        </p>
      )}
      <ProjectPresence projectId={project.id} memberIds={view.access.filter((a) => a.access.kind !== 'none').map((a) => a.memberId)} />
      {view.canManage && <p className="muted small">Chaque choix est enregistré tout de suite.</p>}
      <div className="team-access" role="group" aria-label={`Accès au projet ${project.name}`}>
        {[...within, ...beyond].map((m) => (
          <Fragment key={m.id}>
            {within.length > 0 && m === beyond[0] && <h3 className="small">Autres membres de l’équipe</h3>}
            <div className="team-access-row" data-access={m.name}>
              <Avatar name={m.name} />
              <span>
                {m.name}
                {m.me && <span className="muted"> (vous)</span>}
                {hasLeft(team, m) && <span className="muted"> (plus d’ordinateur dans l’équipe)</span>}
                <AccessLines team={team} access={accessOfMember(m)} />
              </span>
              {canChangeAccess(view, team, m) ? (
                <AccessSelect team={team} label={`Accès ${ofPerson(m.name)}`} value={accessOfMember(m)} owners={view.canNameOwners} onChange={(a) => void change(m, a)} />
              ) : (
                <span className="muted">{accessLabel(accessOfMember(m), team)}</span>
              )}
            </div>
          </Fragment>
        ))}
      </div>
      {project.here !== false && <TakeOverNotice project={project} writable={mine === null || mine.temps !== 'read'} reread={JSON.stringify(view.access)} />}
      {view.canNameOwners && (
        <Button variant="ghost" disabled={runner.busy} onClick={() => void stop()}>
          Arrêter le partage…
        </Button>
      )}
    </>
  );
}
