/** Une équipe de trois vrais Espaces de travail avec ses droits (D-535), et de quoi y simuler un programme modifié. */
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamDevice, type TeamProjectScope, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { TEAM_RUBRICS, type TeamProfileCells } from '../../src/core/team/profiles';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam } from '../../src/backend/modules/team/rights/port';
import { sha256 } from '../../src/backend/util/hash';
import { creer, echanger, modifier, ouvrir, suivre, type Envoi, type Poste } from './postes';

export const stateOf = (ops: readonly TeamActOp[]): TeamState =>
  new TeamState(ops, { teamId: 't', root: ops.find((o) => o.acts[0]?.kind === 'open')!.sha256 }, { device: () => true, seals: () => true });
/** Aucune signature n'est contrôlée ici : seule la forme compte. */
export const CLE = `${'A'.repeat(43)}=`;
export const membre = (p: Poste): string => p.changes.register.writer()!.memberId;
export const ordinateur = (p: Poste): TeamDevice => ({ id: p.deviceId, memberId: membre(p), label: p.nom, signKey: CLE, exchangeKey: CLE, proof: `${'A'.repeat(86)}==` });
export const fiche = (p: Poste, admin: boolean, personId: string | null = null) => ({ id: membre(p), name: p.nom, personId, admin });
/** Un identifiant que cet ordinateur aurait pu faire. */
export const idDe = (p: Poste): string => `${newId().slice(0, 24)}${idMark(p.deviceId)}`;
export const partout = (right: 'edit' | 'delete'): TeamProfileCells => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));

/**
 * Ana ouvre l'équipe et partage un projet ; Bao a ces droits, Cleo tous en Modification. `avant` : ce qu'Ana fait avant d'être dans l'équipe.
 * `avecFiches` : chaque membre a sa fiche de personne, sous son identifiant de membre. `dansLePartage` : l'accès de Bao part avec le partage, comme à l'écran, donc avant la méthode du projet.
 */
export async function equipe(cells: TeamProfileCells, methode: (p: Poste) => Promise<string> = () => Promise.resolve('builtin.simple'), { avant, dansLePartage = false, avecFiches = false }: { avant?: (app: BackendApp) => Promise<void>; dansLePartage?: boolean; avecFiches?: boolean } = {}) {
  const liste = (await ouvrir([{ nom: 'Ana', ...(avant ? { avant } : {}) }, { nom: 'Bao' }, { nom: 'Cleo' }])) as [Poste, Poste, Poste];
  const [a, b, c] = liste;
  for (const p of liste) {
    provideTeam(p.s, () => ({ state: stateOf(p.changes.teamOps()), memberId: membre(p), deviceId: p.deviceId, stateOf, nextRef: (scope: TeamScope) => ({ deviceId: p.deviceId, seq: (p.changes.received()[teamScopeKey(scope)]?.[p.deviceId] ?? 0) + 1, scope, teamSeen: p.changes.received().team! }) } as never));
    p.changes.useLaw(teamLawOf(p.s));
  }
  const sienne = (p: Poste): string | null => (avecFiches ? membre(p) : null);
  a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true, sienne(a)), device: ordinateur(a) }]);
  a.changes.act([b, c].flatMap((p): TeamAct[] => [{ kind: 'member-add', member: fiche(p, false, sienne(p)) }, { kind: 'device-add', device: ordinateur(p) }]));
  const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: await methode(a) })).id;
  const premiere = await creer(a, projet, 'Écrire le cahier des charges');
  const profil = { id: newId(), name: 'Profil de Bao', cells };
  const acces: TeamAct[] = [
    { kind: 'profile-set', profile: profil, cut: {} },
    { kind: 'access-set', project: { kind: 'project', id: projet, by: a.deviceId }, memberId: membre(b), access: { kind: 'profile', profileId: profil.id }, cut: {} },
  ];
  const scope = a.changes.shareProject(projet, dansLePartage ? acces : []) as TeamProjectScope;
  const donner = (p: Poste, droits: TeamProfileCells | 'none'): void => {
    const profileId = newId();
    const access: TeamAccess = droits === 'none' ? { kind: 'none' } : { kind: 'profile', profileId };
    const recus = a.changes.heads(teamScopeKey(scope))[p.deviceId];
    const cut = { [teamScopeKey(scope)]: recus ? { [p.deviceId]: recus } : {} };
    a.changes.act([...(droits === 'none' ? [] : [{ kind: 'profile-set' as const, profile: { id: profileId, name: `Profil ${profileId}`, cells: droits }, cut: {} }]), { kind: 'access-set', project: scope, memberId: membre(p), access, cut }]);
  };
  if (!dansLePartage) donner(b, cells);
  donner(c, partout('edit'));
  suivre([b, c], scope);
  echanger(liste);
  return { a, b, c, liste, scope, projet, fiche: premiere.id, donner };
}
export const refus = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused' ORDER BY device_id, seq").map((r) => r.reason);
export const verdicts = (p: Poste): unknown[] => p.s.db.all("SELECT scope, device_id, seq, state FROM team_ops WHERE state <> 'waiting' ORDER BY scope, device_id, seq");
/** Un vrai lot de ce poste, dont les lignes sont remplacées. */
export async function fabriquer(p: Poste, id: string, rows: TeamRow[]): Promise<Envoi> {
  await modifier(p, id, { title: `Prétexte ${newId()}` });
  const [lot] = p.envoyer() as [Envoi];
  return { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
}
