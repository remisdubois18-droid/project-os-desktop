/**
 * Les gestes d'équipe au Journal de chaque ordinateur (D-548) : qui a partagé un projet, changé un accès, un profil ou la liste des membres. Ces lignes
 * se calculent ici, d'après les actes acceptés, et ne s'échangent jamais : le genre « team » est propre au poste.
 */
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamProjectScope } from '../../../../core/contracts/team';
import { jsonEqual } from '../../../../core/domain/canonical';
import { journalActionText } from '../../../../core/journal/action-labels';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import { givesSuppliers, isRulesStart } from '../../../../core/team/editions';
import { covers, seqsOf } from '../../../../core/team/merge';
import { sha256 } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamChangesOf } from '../changes/service';
import { instantOf } from '../members/membership';
import { teamHere, type TeamHere } from './port';

type Lot = Pick<TeamActOp, 'deviceId' | 'seq' | 'sha256'>;
interface Line {
  op: TeamActOp;
  mark: string;
  action: string;
  summary: string;
  projectId: string | null;
}

/** Repère d'un acte, gardé avec sa ligne : la même ligne ne s'écrit pas deux fois. Il reste quand un effacement définitif vide la ligne. */
function markOf({ sha256: sha }: Pick<Lot, 'sha256'>, index: number): string {
  const h = sha256(`${sha} ${index}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
const slot = ({ deviceId, seq }: Pick<Lot, 'deviceId' | 'seq'>): string => `${deviceId} ${seq}`;
/** Ce qui rattache une ligne à son acte. */
export const lineOf = (op: Lot, summary: string, index = 0) => ({ correlationId: markOf(op, index), data: { summary, lot: slot(op) } });

const quoted = (name: string): string => `« ${name} »`;

/** Rejoue les actes acceptés, par date, et rend ceux qui ont changé quelque chose que la personne d'ici peut lire. */
function linesOf(s: WorkspaceSession, here: TeamHere, ops: readonly TeamActOp[], isOld: (op: TeamActOp) => boolean): Line[] {
  const { state, memberId: me } = here;
  const names = new Map(state.listMembers().map((m) => [m.id, m.name]));
  const devices = new Map(state.listDevices().map(({ device, label }) => [device.id, { ...device, label }]));
  const nameOf = (id: string | undefined): string => names.get(id ?? '') ?? 'une autre personne';
  const titles = new Map(s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects').map((p) => [p.id, p.name]));

  const admins = new Set<string>();
  const live = new Set<string>();
  const profiles = new Map<string, { name: string; cells: unknown }>();
  /** Qui a le droit « Fournisseurs » (D-1207). */
  const suppliers = new Set<string>();
  const shared = new Set<string>();
  const access = new Map<string, TeamAccess>();
  const accessOf = (key: string, id: string): TeamAccess => access.get(`${key} ${id}`) ?? { kind: 'none' };
  const isGone = (memberId: string | undefined): boolean => ![...live].some((id) => devices.get(id)?.memberId === memberId);

  /** Applique l'acte. Rend l'action et la phrase, ou `null` : rien n'a changé, ou cela se dit déjà autrement. */
  const read = (act: TeamAct, op: TeamActOp): [action: string, summary: string] | null => {
    const by = devices.get(op.deviceId)?.memberId;
    const who = nameOf(by);
    /** Un projet que cet ordinateur n'a pas reste sans nom. */
    const at = (known: string, unknown: string, project: TeamProjectScope): string => {
      const title = titles.get(project.id);
      return title === undefined ? `${unknown} projet partagé par ${nameOf(devices.get(project.by)?.memberId)}` : `${known} ${quoted(title)}`;
    };
    switch (act.kind) {
      case 'open':
        live.add(act.device.id);
        admins.add(act.member.id);
        return null;
      case 'member-add':
        if (act.member.admin) admins.add(act.member.id);
        for (const x of op.acts) if (x.kind === 'device-add' && x.device.memberId === act.member.id) return ['member_accept', `${act.member.name} (${x.device.label})`];
        return ['member_accept', act.member.name];
      case 'device-add':
        live.add(act.device.id);
        return null;
      case 'member-admin':
        if (admins.has(act.memberId) === act.admin) return null;
        admins[act.admin ? 'add' : 'delete'](act.memberId);
        return [act.admin ? 'admin_add' : 'admin_remove', nameOf(act.memberId)];
      case 'member-remove': {
        const was = !isGone(act.memberId);
        for (const id of [...live]) if (devices.get(id)?.memberId === act.memberId) live.delete(id);
        admins.delete(act.memberId);
        return was ? ['member_remove', nameOf(act.memberId)] : null;
      }
      case 'device-remove': {
        const device = devices.get(act.deviceId);
        if (!device || !live.delete(act.deviceId)) return null;
        const leaves = device.memberId === by && ![...live].some((id) => devices.get(id)?.memberId === by && !op.acts.some((x) => x.kind === 'device-remove' && x.deviceId === id));
        // Partir, c'est retirer tous ses ordinateurs d'un même geste : une seule ligne le dit.
        if (leaves && op.acts.find((x) => x.kind === 'device-remove') !== act) return null;
        return leaves ? ['member_remove', who] : ['device_remove', `${nameOf(device.memberId)} (${device.label})`];
      }
      case 'profile-set': {
        const { id, name, cells } = act.profile;
        // Signé par l'application, pas par la personne (D-1206).
        if (isRulesStart(id)) return null;
        if (names.has(id)) {
          if (suppliers.has(id) || !givesSuppliers(cells)) return null;
          suppliers.add(id);
          return ['suppliers_give', `${who} a donné à ${nameOf(id)} le droit « Fournisseurs »`];
        }
        const before = profiles.get(id);
        if (before && jsonEqual(before, { name, cells })) return null;
        profiles.set(id, { name, cells });
        if (!before) return ['profile_create', `${who} a créé le profil ${quoted(name)}`];
        return ['profile_change', `${who} a changé le profil ${quoted(before.name)}${before.name === name ? '' : `, devenu ${quoted(name)}`}`];
      }
      case 'profile-remove': {
        if (names.has(act.profileId)) return suppliers.delete(act.profileId) ? ['suppliers_take', `${who} a retiré à ${nameOf(act.profileId)} le droit « Fournisseurs »`] : null;
        const before = profiles.get(act.profileId);
        return before && profiles.delete(act.profileId) ? ['profile_remove', `${who} a supprimé le profil ${quoted(before.name)}`] : null;
      }
      case 'project-share': {
        const key = teamScopeKey(act.project);
        if (shared.has(key)) return null;
        shared.add(key);
        if (by !== undefined && !access.has(`${key} ${by}`)) access.set(`${key} ${by}`, { kind: 'owner' });
        const title = titles.get(act.project.id);
        return ['project_share', `${who} a partagé ${title === undefined ? 'un projet' : `le projet ${quoted(title)}`}`];
      }
      case 'project-unshare':
        return shared.delete(teamScopeKey(act.project)) ? ['project_unshare', `${who} a arrêté le partage ${at('de', 'd’un', act.project)}`] : null;
      case 'access-set': {
        const key = teamScopeKey(act.project);
        const before = accessOf(key, act.memberId);
        if (jsonEqual(before, act.access)) return null;
        access.set(`${key} ${act.memberId}`, act.access);
        const self = act.memberId === by;
        const whom = nameOf(act.memberId);
        if (act.access.kind === 'owner') return ['access_owner', self ? `${who} a pris la responsabilité ${at('de', 'd’un', act.project)}` : `${who} a nommé ${whom} responsable ${at('de', 'd’un', act.project)}`];
        if (act.access.kind === 'none') {
          // Partagé de nouveau sans lui rouvrir : la personne n'avait déjà plus rien.
          if (op.acts.some((x) => x.kind === 'project-share' && teamScopeKey(x.project) === key)) return null;
          return ['access_remove', `${who} a retiré ${self ? 'son propre accès' : `l’accès de ${whom}`} ${at('à', 'à un', act.project)}`];
        }
        const profile = profiles.get(act.access.profileId);
        const given = profile ? `l’accès ${quoted(profile.name)}` : 'un accès';
        return ['access_give', `${who} ${self ? `a pris ${given}` : `a donné ${given} à ${whom}`} ${at('dans', 'dans un', act.project)}`];
      }
      default:
        return null;
    }
  };

  /** Ouvert à la personne d'ici à cet instant, ou elle est administratrice. */
  const canRead = (project: TeamProjectScope): boolean => admins.has(me) || (shared.has(teamScopeKey(project)) && accessOf(teamScopeKey(project), me).kind !== 'none');
  const lines: Line[] = [];
  for (const op of [...ops].sort((a, b) => (a.stamp < b.stamp ? -1 : 1))) {
    const refused = state.refusedActs.get(slot(op)) ?? [];
    const readable = new Set(op.acts.filter((act) => 'project' in act && canRead(act.project)));
    const said = op.acts.map((act, i) => (refused.includes(i) ? null : read(act, op)));
    if (isOld(op)) continue;
    op.acts.forEach((act, i) => {
      const project = 'project' in act ? act.project : null;
      // Avant ou après le geste entier : le partage se lit aussi chez qui en reçoit l'accès dans le même geste.
      if (!said[i] || (project && !readable.has(act) && !canRead(project))) return;
      // Le numéro du projet suit la ligne : effacer le projet pour de bon l'efface aussi.
      lines.push({ op, mark: markOf(op, i), action: said[i][0], summary: said[i][1], projectId: project && titles.has(project.id) ? project.id : null });
    });
  }
  return lines;
}

/**
 * Ce que l'ordinateur qui a inscrit celui-ci savait déjà est ancien : un nouveau venu ne le relit pas. Une identité neuve (base restaurée) est inscrite
 * par celle d'avant : c'est l'entrée de la première qui compte.
 */
function oldBefore(state: TeamState, ops: readonly TeamActOp[], deviceId: string, renewals: number): ((op: TeamActOp) => boolean) | null {
  const entryOf = (id: string): TeamActOp | undefined =>
    ops.find((op) => op.acts.some((act, i) => (act.kind === 'open' || act.kind === 'device-add') && act.device.id === id && !state.refusedActs.get(slot(op))?.includes(i)));
  let entry = entryOf(deviceId);
  for (let n = renewals; n > 0 && entry; n--) entry = entryOf(entry.deviceId) ?? entry;
  if (!entry) return null;
  const known = { ...seqsOf(entry.seen), [entry.deviceId]: entry.seq };
  return (op) => covers(known, { [op.deviceId]: op.seq });
}

/** Écrit les lignes qui manquent. Dans la transaction en cours, ou la sienne. */
export function tellTeamActs(s: WorkspaceSession): void {
  const here = teamHere(s);
  if (!here) return;
  // Un lot d'ici pas encore fermé n'a pas son empreinte définitive.
  const ops = teamChangesOf(s).teamOps().filter((op) => !op.sha256.startsWith('local:'));
  const entityId = s.db.get<{ team_id: string }>('SELECT team_id FROM team_self')?.team_id ?? 'team';
  const told = s.db.all<{ action: string; project_id: string | null; mark: string | null; data: string | null }>(
    "SELECT action, project_id, correlation_id AS mark, data FROM events WHERE entity_id = ? AND entity_kind = 'team' ORDER BY seq",
    entityId,
  );
  const isOld = oldBefore(here.state, ops, here.deviceId, told.filter((e) => e.action === 'device_renew').length);
  if (!isOld) return;
  /** Dernière ligne dite de chaque acte. */
  const last = new Map(told.flatMap((e) => (e.mark === null ? [] : [[e.mark, e] as const])));
  const members = new Map(here.state.listDevices().map(({ device }) => [device.id, device.memberId]));
  const names = new Map(here.state.listMembers().map((m) => [m.id, m.name]));
  const accepted = new Map(ops.flatMap((op) => op.acts.map((_, i) => [markOf(op, i), !here.state.refusedActs.get(slot(op))?.includes(i)] as const)));
  const slots = new Set(ops.map(slot));
  s.tx(() => {
    for (const { op, mark, action, summary, projectId } of linesOf(s, here, ops, isOld)) {
      const before = last.get(mark);
      if (before && before.action !== 'act_void') continue;
      const write = (): void => void s.atInstant(instantOf(op.stamp), () => s.record({ projectId, entityKind: 'team', entityId, action, ...lineOf(op, summary), correlationId: mark }));
      const author = members.get(op.deviceId);
      if (author === undefined || author === here.memberId) write();
      else s.runServiceOperation({ kind: 'team', operationId: mark, accountId: author, accountName: names.get(author) ?? '' }, write);
    }
    // Le Journal ne se réécrit pas : un acte refusé après coup laisse sa ligne, et une autre dit qu'il n'a rien changé.
    for (const [mark, e] of last) {
      const { summary, lot } = (JSON.parse(e.data ?? '{}') ?? {}) as { summary?: string; lot?: string };
      if (e.action === 'act_void' || summary === undefined || lot === undefined || (accepted.get(mark) ?? !slots.has(lot))) continue;
      const what = /^(member|admin|device)_/.test(e.action) ? `${journalActionText(e.action, 'team')} : ${summary}` : summary;
      s.record({ projectId: e.project_id, entityKind: 'team', entityId, action: 'act_void', data: { summary: `Resté sans effet : ${what}`, lot }, correlationId: mark });
    }
  });
}

/** Une fois par passage de la boucle d'échange : rien n'est relu tant que l'équipe n'a pas changé. */
export class TeamJournal {
  private done: TeamState | null = null;
  constructor(private readonly s: WorkspaceSession) {}

  pass(): void {
    const state = teamHere(this.s)?.state ?? null;
    if (state === this.done || this.s.inBatch) return;
    tellTeamActs(this.s);
    this.done = state;
  }
}
