/** « Ses projets… » : à quoi une personne a accès, et plusieurs projets ouverts d'un seul geste. Un projet à la fois : `ProjectAccess`. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamMemberView, TeamSharedProjectView } from '../../../core/contracts/api/team';
import type { TeamAccess } from '../../../core/contracts/team';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { AccessSelect } from './ProjectAccess';
import { accessChangesQuestion, accessIn, accessKey, accessLabel, canChangeAccess, hasLeft, NO_ACCESS, ofPerson, ownersText } from './team-texts';
import { stay, useTeamRunner } from './use-team';

interface Line {
  project: TeamSharedProjectView;
  before: TeamAccess;
  /** La personne d'ici peut changer cet accès. */
  free: boolean;
}

export function MemberProjects({ team, member, onClose }: { team: TeamActiveView; member: TeamMemberView; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const [chosen, setChosen] = useState<Readonly<Record<string, TeamAccess>>>({});
  /** Pour toutes les lignes sans accès ; un choix fait sur une ligne passe avant. */
  const [forAll, setForAll] = useState<TeamAccess>(NO_ACCESS);
  // Une personne partie, ou un projet à la corbeille : seuls les accès encore en place se montrent.
  const left = hasLeft(team, member);
  const lines = team.projects
    .map((project): Line => ({ project, before: accessIn(project, member.id), free: canChangeAccess(project, team, member) }))
    .filter((l) => l.before.kind !== 'none' || (l.free && !left && l.project.notice !== 'trashed'));
  const after = (l: Line): TeamAccess => (!l.free ? l.before : (chosen[l.project.id] ?? (l.before.kind === 'none' ? forAll : l.before)));
  const changes = lines.map((l) => ({ id: l.project.id, name: l.project.name, before: l.before, after: after(l) })).filter((c) => accessKey(c.before) !== accessKey(c.after));
  useLockGuard(changes.length > 0, 'refuse');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (changes.length === 0) return;
    const question = accessChangesQuestion(member.name, changes);
    if (question && !(await askConfirm(question))) return;
    const access = changes.map((c) => ({ projectId: c.id, access: c.after }));
    if (await runner.run(() => call('team.setMemberAccess', { memberId: member.id, access }), `Accès ${ofPerson(member.name)} enregistrés`)) onClose();
  };
  const [open, closed] = [lines.filter((l) => l.before.kind !== 'none'), lines.filter((l) => l.before.kind === 'none')];
  const rows = (some: readonly Line[]) =>
    some.map((l) => (
      <div key={l.project.id} className="team-access-row is-project" data-access={l.project.name}>
        <span>
          {l.project.name}
          <span id={`${id}-${l.project.id}`} className="muted small team-access-note">
            {ownersText(l.project)}
          </span>
        </span>
        {l.free ? (
          <AccessSelect
            team={team}
            label={`Accès à « ${l.project.name} »`}
            describedBy={`${id}-${l.project.id}`}
            value={after(l)}
            owners={l.project.canNameOwners}
            onChange={(a) => setChosen({ ...chosen, [l.project.id]: a })}
          />
        ) : (
          <span className="muted">{accessLabel(l.before, team)}</span>
        )}
      </div>
    ));
  return (
    <Modal
      title={`Projets ${ofPerson(member.name)}`}
      onClose={runner.busy ? stay : onClose}
      footer={
        lines.some((l) => l.free) ? (
          <>
            <Button disabled={runner.busy} onClick={onClose}>
              Annuler
            </Button>
            <Button variant="primary" type="submit" form={id} disabled={changes.length === 0 || runner.busy}>
              Enregistrer les accès
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Fermer</Button>
        )
      }
    >
      <form id={id} className="team-member-projects" onSubmit={(e) => void save(e)}>
        <ErrorBanner error={runner.error} />
        <p>
          {member.name} ne voit que les projets qui lui sont ouverts.{!team.admin && ' Seuls ceux qui vous sont ouverts sont dans cette liste.'}
        </p>
        {open.length > 0 && (
          <fieldset className="team-access">
            <legend>A accès à {plural(open.length, 'projet', 'projets')}</legend>
            {rows(open)}
          </fieldset>
        )}
        {closed.length > 0 && (
          <fieldset className="team-access">
            <legend>N’a pas accès à {plural(closed.length, 'projet', 'projets')}</legend>
            {closed.length > 1 && (
              <div className="team-access-row is-project is-all">
                <span>Même accès pour ces {closed.length} projets</span>
                <AccessSelect team={team} label={`Même accès pour ces ${closed.length} projets`} value={forAll} owners={false} onChange={setForAll} />
              </div>
            )}
            {rows(closed)}
          </fieldset>
        )}
        {lines.length === 0 && <p>Aucun projet ne lui est ouvert.</p>}
      </form>
    </Modal>
  );
}
