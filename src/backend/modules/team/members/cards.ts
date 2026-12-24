/**
 * Fiches de personnes des membres (D-539) : chaque membre a la sienne, la même sur chaque ordinateur, et c'est sa fiche « moi ». Après un échange, ce que
 * la liste reçue a changé (nom, fusion) se suit dans les projets d'ici.
 */
import { PosError } from '../../../../core/contracts/errors';
import { sameName } from '../../../../core/domain/workcal-resolve';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, type PeopleRegistry } from '../../../../core/people/fields';
import { NO_PEOPLE_FOLLOW, PEOPLE_FOLLOW_SERVICE, type PeopleFollow, type TeamPeople } from '../../../../core/people/team';
import type { WorkspaceSession } from '../../../workspace/session';
import type { TeamChanges } from '../changes/engine';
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
  return {
    newCardId: (name) => (inTeam() ? changes.newCardId(name) : null),
    memberOf(personId) {
      const here = inTeam();
      const member = here && present(here).find((m) => m.personId === personId);
      return member ? { name: member.name, me: member.id === here!.memberId } : null;
    },
    mine() {
      const here = inTeam();
      return (here && present(here).find((m) => m.id === here.memberId)?.personId) ?? null;
    },
    without(projectId) {
      const here = inTeam();
      const scope = here && sharedScope(here, projectId);
      if (!here || !scope) return null;
      const members = here.state.listMembers();
      const inside = new Set(members.filter((m) => !m.removed && here.state.accessOf(scope, m.id).kind !== 'none').map((m) => m.personId));
      // Qui revient reçoit un nouveau membre, avec la même fiche : un seul accès ouvert suffit.
      return new Map(members.flatMap((m) => (m.personId !== null && !inside.has(m.personId) ? [[m.personId, m.name] as const] : [])));
    },
  };
}

/** Une fois par passage, quand un lot reçu ou un geste a pu changer quelque chose. */
export class CardsFollower {
  private done = '';
  constructor(private readonly s: WorkspaceSession, private readonly changes: TeamChanges) {}

  pass(): void {
    const here = teamHere(this.s);
    if (!here || this.s.inBatch) return;
    const at = JSON.stringify(this.s.db.get('SELECT max(rowid) AS last, (SELECT group_concat(id) FROM people WHERE me = 1) AS me, (SELECT count(*) FROM people_aliases) AS aliases FROM team_ops'));
    if (at === this.done) return;
    try {
      this.s.service<PeopleFollow>(PEOPLE_FOLLOW_SERVICE, () => NO_PEOPLE_FOLLOW).follow({
        isTeamCard: (id) => this.changes.isTeamCard(id),
        names: (id) => this.owned(here, id) !== 'other' && this.isFirst(here, id),
        times: (id) => this.owned(here, id) !== 'other',
        locally: (fn) => this.changes.locally(fn),
      });
    } catch (e) {
      // Un refus (droit retiré entre-temps, projet prêté) ne doit pas arrêter les échanges ; le passage suivant reprend.
      if (!PosError.is(e)) throw e;
    }
    this.done = at;
  }

  private owned(here: TeamHere, projectId: string): 'personal' | 'owner' | 'other' {
    if (!sharedScope(here, projectId)) return 'personal';
    return myRights(this.s, projectId)?.owner ? 'owner' : 'other';
  }
  /** Un seul ordinateur réécrit les noms d'un projet partagé : le Journal ne le dit qu'une fois. */
  private isFirst(here: TeamHere, projectId: string): boolean {
    const scope = sharedScope(here, projectId);
    if (!scope) return true;
    const owners = here.state.listDevices().filter((d) => !d.removed && here.state.accessOf(scope, d.device.memberId).kind === 'owner').map((d) => d.device.id);
    return owners.sort()[0] === here.deviceId;
  }
}
