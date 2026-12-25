/** Onglet « Profils » : réglages de droits nommés, donnés ensuite à chaque personne, projet par projet. */
import { useId, useState, type FormEvent } from 'react';
import type { TeamActiveView, TeamProfileView } from '../../../core/contracts/api/team';
import { TEAM_EXAMPLE_PROFILES, TEAM_RIGHT_LABELS, TEAM_RIGHTS, TEAM_RUBRIC_LABELS, TEAM_RUBRICS, teamProfileRight, type TeamCellRight, type TeamProfileCells, type TeamRight, type TeamRubric } from '../../../core/team/profiles';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { useLockGuard } from '../../components/leave-guard';
import { OtherActions } from '../../components/OtherActions';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { profileLines } from './team-texts';
import { closeAsking, stay, useTeamRunner } from './use-team';

/** Deux noms que l'équipe confond : majuscules et accents ne comptent pas (même règle que `rights/service.ts`). */
export const sameProfileName = (a: string, b: string): boolean => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' }) === 0;

/** Ce que couvre une rubrique, quand son nom ne le dit pas. */
const RUBRIC_HINTS: Partial<Record<TeamRubric, string>> = {
  pilotage: 'La fiche du projet, les étapes, les jalons et les points d’avancement.',
  temps: 'Répartir le travail, valider les heures des autres.',
  autres: 'Hypothèses, problèmes, parties prenantes et tout ce qui n’a pas sa ligne ici.',
};

const timesGiven = (n: number): string => (n === 1 ? 'une fois' : `${n} fois`);

/** Une case absente vaut Lecture : elle n'est jamais écrite. */
export function withRight(cells: TeamProfileCells, rubric: TeamRubric, right: TeamRight): TeamProfileCells {
  const kept = TEAM_RUBRICS.flatMap((r): [TeamRubric, TeamCellRight][] => {
    const value = r === rubric ? right : teamProfileRight(cells, r);
    return value === 'read' ? [] : [[r, value]];
  });
  return Object.fromEntries(kept);
}

function ProfileDialog({ team, profile, onClose }: { team: TeamActiveView; profile: TeamProfileView | null; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const [name, setName] = useState(profile?.name ?? '');
  const [start] = useState<TeamProfileCells>(profile?.cells ?? {});
  const [cells, setCells] = useState(start);
  const changed = name !== (profile?.name ?? '') || cells !== start;
  useLockGuard(changed, 'refuse');
  const leave = closeAsking(changed, onClose);
  const same = team.profiles.some((p) => p.id !== profile?.id && sameProfileName(p.name, name));
  const ready = name.trim() !== '' && !same;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (ready && (await runner.run(() => call('team.saveProfile', { profileId: profile?.id ?? null, name: name.trim(), cells: { ...cells } }), 'Profil enregistré'))) onClose();
  };
  return (
    <Modal
      title={profile ? `Modifier le profil « ${profile.name} »` : 'Nouveau profil'}
      onClose={runner.busy ? stay : leave}
      // `leave` pose la question ; à la fermeture de l'application, un texte tapé est toujours signalé.
      ownQuestion={() => true}
      footer={
        <>
          <Button disabled={runner.busy} onClick={leave}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form={id} disabled={!ready || runner.busy}>
            Enregistrer le profil
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)}>
        <ErrorBanner error={runner.error} />
        <FormField label="Nom du profil" htmlFor={`${id}-name`} required error={same ? 'Un profil porte déjà ce nom.' : undefined}>
          <input id={`${id}-name`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} data-autofocus />
        </FormField>
        <p className="muted small">Tout le projet se lit toujours. « Suppression » comprend « Modification ».</p>
        <div className="team-rights">
          {TEAM_RUBRICS.map((r) => (
            <div key={r} className="team-rights-row">
              <div>
                <label htmlFor={`${id}-${r}`}>{TEAM_RUBRIC_LABELS[r]}</label>
                {RUBRIC_HINTS[r] && (
                  <span id={`${id}-${r}-hint`} className="team-check-hint">
                    {RUBRIC_HINTS[r]}
                  </span>
                )}
              </div>
              <select id={`${id}-${r}`} aria-describedby={RUBRIC_HINTS[r] && `${id}-${r}-hint`} value={teamProfileRight(cells, r)} onChange={(e) => setCells(withRight(cells, r, e.target.value as TeamRight))}>
                {TEAM_RIGHTS.map((right) => (
                  <option key={right} value={right}>
                    {TEAM_RIGHT_LABELS[right]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        {profile !== null && profile.usedBy > 0 && <p className="muted small">Ce profil est déjà donné {timesGiven(profile.usedBy)}. Le changement vaudra partout où il est donné.</p>}
      </form>
    </Modal>
  );
}

export function ProfilesPart({ team }: { team: TeamActiveView }) {
  const runner = useTeamRunner();
  const [editing, setEditing] = useState<{ profile: TeamProfileView | null } | null>(null);
  const examples = TEAM_EXAMPLE_PROFILES.filter((e) => !team.profiles.some((p) => sameProfileName(p.name, e.name)));
  const remove = async (p: TeamProfileView) => {
    const ok = await askConfirm({ title: `Supprimer le profil « ${p.name} » ?`, message: 'Personne ne s’en sert. Les autres profils ne changent pas.', confirmLabel: 'Supprimer le profil', cancelLabel: 'Garder' });
    if (ok) await runner.run(() => call('team.removeProfile', { profileId: p.id }), 'Profil supprimé');
  };
  return (
    <>
      <div className="team-part-head">
        <h2>{plural(team.profiles.length, 'profil', 'profils')}</h2>
        {team.admin && (
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setEditing({ profile: null })}>
            Nouveau profil…
          </Button>
        )}
      </div>
      <p className="muted">Un profil dit ce qu’une personne peut faire dans un projet. Il se choisit à chaque partage.</p>
      <ErrorBanner error={runner.error} />
      <ul className="team-list">
        {team.profiles.map((p) => (
          <li key={p.id} className="team-row" data-profile={p.name}>
            <div className="team-row-main">
              <span className="team-row-title">{p.name}</span>
              {profileLines(p.cells).map((line) => (
                <span key={line} className="small">
                  {line}
                </span>
              ))}
              <span className="muted small">{p.usedBy === 0 ? 'Pas encore donné' : `Donné ${timesGiven(p.usedBy)}.${team.admin ? ' Il se supprime quand plus personne ne l’a.' : ''}`}</span>
            </div>
            {team.admin && (
              <>
                <Button size="sm" onClick={() => setEditing({ profile: p })} aria-label={`Modifier le profil ${p.name}`}>
                  Modifier…
                </Button>
                {p.usedBy === 0 && (
                  <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void remove(p)} aria-label={`Supprimer le profil ${p.name}`}>
                    Supprimer…
                  </Button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {team.admin && examples.length > 0 && (
        <OtherActions label="Ajouter un profil tout prêt">
          <ul className="team-list">
            {examples.map((e) => (
              <li key={e.name} className="team-row">
                <div className="team-row-main">
                  <span className="team-row-title">{e.name}</span>
                  {profileLines(e.cells).map((line) => (
                    <span key={line} className="small">
                      {line}
                    </span>
                  ))}
                </div>
                <Button size="sm" disabled={runner.busy} onClick={() => void runner.run(() => call('team.saveProfile', { profileId: null, name: e.name, cells: { ...e.cells } }), 'Profil ajouté')} aria-label={`Ajouter le profil ${e.name}`}>
                  Ajouter
                </Button>
              </li>
            ))}
          </ul>
        </OtherActions>
      )}
      {editing && <ProfileDialog team={team} profile={editing.profile} onClose={() => setEditing(null)} />}
    </>
  );
}
