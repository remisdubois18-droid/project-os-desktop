/**
 * Fiches de personnes des membres (D-539) : chaque membre a la sienne, la même sur chaque ordinateur, et c'est sa fiche « moi ». Après un échange, ce que
 * la liste reçue a changé (nom) se suit dans les projets d'ici.
 */
import { teamScopeKey } from '../../../../core/contracts/team';
import type { OpRef } from '../../../../core/team/merge';
import { sameName } from '../../../../core/domain/workcal-resolve';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, type PeopleRegistry } from '../../../../core/people/fields';
import { NO_PEOPLE_FOLLOW, PEOPLE_FOLLOW_SERVICE, type PeopleFollow, type TeamPeople } from '../../../../core/people/team';
import type { WorkspaceSession } from '../../../workspace/session';
import type { TeamChanges } from '../changes/engine';
import { keyText } from '../changes/register';
import { timeScopeOf } from '../changes/time-scope';
import { myRights, sharedScope } from '../rights/gate';
import { teamHere, type TeamHere } from '../rights/port';
import type { TeamCards } from './ports';

export function memberCards(s: WorkspaceSession, changes: TeamChanges): TeamCards {
  const registry = (): PeopleRegistry => s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY);
  return {
    cardOf(name, personId) {
      const find = () => {
        const { people } = registry().directory();
        return people.find((p) => p.id === personId) ?? people.find((p) => sameName(p.name, name)) ?? people.find((p) => p.aliases.some((a) => sameName(a, name)));
      };
      if (!find()) registry().register([name]);
      const card = find();
      return card ? changes.settleCard(card.id) : null;
    },
    share: (personId) => void changes.shareCards([personId]),
  };
}

const present = (here: TeamHere) => here.state.listMembers().filter((m) => !m.removed);

/** Ce que la liste des personnes demande à l'équipe. */
export function teamPeople(s: WorkspaceSession, changes: TeamChanges): TeamPeople {
  const inTeam = (): TeamHere | null => {
    const here = teamHere(s);
    return here && present(here).some((m) => m.id === here.memberId) ? here : null;
  };
  const without: TeamPeople['without'] = (projectId) => {
    const here = inTeam();
    const scope = here && sharedScope(here, projectId);
    if (!here || !scope) return null;
    const members = here.state.listMembers();
    const inside = new Set(members.filter((m) => !m.removed && here.state.accessOf(scope, m.id).kind !== 'none').map((m) => m.personId));
    // Qui revient reçoit un nouveau membre, avec la même fiche : un seul accès ouvert suffit.
    return new Map(members.flatMap((m) => (m.personId !== null && !inside.has(m.personId) ? [[m.personId, m.name] as const] : [])));
  };
  return {
    newCardId: (name) => (inTeam() ? changes.newCardId(name) : null),
    isMember: (personId) => inTeam()?.state.listMembers().some((m) => m.personId === personId) ?? false,
    mine() {
      const here = inTeam();
      return (here && present(here).find((m) => m.id === here.memberId)?.personId) ?? null;
    },
    without,
    lateTimes(projectId) {
      const here = inTeam();
      const project = here && sharedScope(here, projectId);
      const out = without(projectId);
      if (!here || !project || !out?.size) return [];
      const time = timeScopeOf(project);
      const { register } = changes;
      const judged = new Map<string, boolean>();
      /** Accepté par la seule exception des heures notées avant d'apprendre le retrait. */
      const isLate = (ref: OpRef): boolean => {
        const at = `${ref.deviceId} ${ref.seq}`;
        if (!judged.has(at)) {
          const seens = register.seensOf(teamScopeKey(time), ref);
          const verdict = seens && here.state.judge({ ...ref, scope: time, teamSeen: { ...seens.teamSeen } });
          judged.set(at, verdict !== null && !verdict.ok && verdict.reason === 'access');
        }
        return judged.get(at)!;
      };
      return [...out].flatMap(([personId, name]) => {
        const written = s.db.all<{ item_id: string; day: string }>('SELECT item_id, day FROM timesheets_entries WHERE project_id = ? AND person_id = ?', projectId, personId);
        const entries = written.filter((e) => {
          const last = register.lastWriter(teamScopeKey(time), 'timesheets_entries', keyText([e.item_id, personId, e.day]));
          return last !== null && isLate(last);
        }).length;
        return entries > 0 ? [{ personId, name, entries }] : [];
      });
    },
  };
}

/** Une fois par passage : rien n'est lu des projets tant qu'aucun membre n'a changé de nom. */
export class CardsFollower {
  constructor(private readonly s: WorkspaceSession, private readonly changes: TeamChanges) {}

  pass(): void {
    const here = teamHere(this.s);
    if (!here || this.s.inBatch) return;
    this.s.service<PeopleFollow>(PEOPLE_FOLLOW_SERVICE, () => NO_PEOPLE_FOLLOW).follow({
      members: here.state.listMembers().flatMap((m) => m.personId ?? []),
      names: (id) => this.isMine(here, id),
      locally: (fn) => this.changes.locally(fn),
    });
  }

  /** Projet d'ici, ou partagé dont cette personne est responsable : un seul ordinateur y réécrit les noms, et le Journal ne le dit qu'une fois. */
  private isMine(here: TeamHere, projectId: string): boolean {
    const scope = sharedScope(here, projectId);
    const devices = here.state.listDevices();
    if (!scope) {
      // Copie d'un projet dont le partage s'est arrêté : la changer empêcherait de le suivre de nouveau.
      const last = this.changes.register.lastScopeOf(projectId);
      return last === null || last.kind !== 'project' || devices.find((d) => d.device.id === last.by)?.device.memberId === here.memberId;
    }
    if (myRights(this.s, projectId)?.owner !== true) return false;
    const owners = devices.filter((d) => !d.removed && here.state.accessOf(scope, d.device.memberId).kind === 'owner').map((d) => d.device.id);
    return owners.sort()[0] === here.deviceId;
  }
}
