/**
 * Les règles de l'équipe, telles que le relevé des changements (D-532) les demande : chaque geste d'ici est jugé avant d'être enregistré, chaque lot
 * reçu avant d'être montré, par la même fonction (`judgeLot`, D-535).
 */
import { PosError } from '../../../../core/contracts/errors';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { teamScopeKey, type TeamAct, type TeamRow, type TeamScope, type TeamSeen } from '../../../../core/contracts/team';
import type { TeamOpRef, TeamRefusal, TeamState } from '../../../../core/team/acts';
import type { OpRef } from '../../../../core/team/merge';
import { lotAuthor } from '../../../../core/team/rights/author';
import { judgeLot, refusalMessage, type RightsFacts } from '../../../../core/team/rights/judge';
import { isGuarded, TEAM_TABLE_RULES } from '../../../../core/team/rights/tables';
import type { WorkspaceSession } from '../../../workspace/session';
import type { JudgedLot, TeamChanges, TeamLaw } from '../changes/engine';
import { isMadeBy } from '../changes/register';
import { teamChangesOf } from '../changes/service';
import { teamHere, type TeamHere } from './port';

const TEAM_REFUSALS: Readonly<Record<TeamRefusal, string>> = {
  unknown: 'Cet ordinateur n’est pas inscrit dans l’équipe : rien n’a été enregistré.',
  removed: 'Cet ordinateur a été retiré de l’équipe : rien n’a été enregistré dans ce projet partagé.',
  forked: 'L’équipe a écarté cet ordinateur, car une copie de ses données a servi ailleurs. Rien n’a été enregistré.',
  project: 'Ce projet n’est plus partagé : rien n’a été enregistré.',
  access: refusalMessage({ code: 'noAccess' }),
};

/** Actes qui n'écartent personne et ne changent aucun droit : aucun lot déjà jugé ne change de verdict. */
const HARMLESS: ReadonlySet<TeamAct['kind']> = new Set(['open', 'member-add', 'device-add', 'key-turn']);
const TEAM = 'team';

export function teamLawOf(session: WorkspaceSession): TeamLaw {
  return new RightsLaw(session);
}

class RightsLaw implements TeamLaw {
  private readonly traits = new Map<string, ReadonlyMap<string, readonly string[]>>();
  constructor(private readonly s: WorkspaceSession) {}

  judge(lot: JudgedLot): string | null {
    // Les actes d'un lot se jugent dans l'état de l'équipe, un par un ; ici, seules comptent les lignes.
    if (lot.rows.length === 0) return null;
    const { state } = this.here();
    const ref = refOf(lot.scope, lot.refs[0]!, lot);
    const verdict = lotAuthor(state, ref);
    if (!verdict.ok) return verdict.reason === 'access' && this.isOwnWork(lot, state, ref) ? null : TEAM_REFUSALS[verdict.reason];
    const refusal = judgeLot(lot, verdict.author, this.factsFor(lot, state));
    return refusal === null || this.isOwnWork(lot, state, ref) ? null : refusalMessage(refusal);
  }

  /**
   * D-278 : les heures faites restent dans le projet. Celles qu'une personne a notées pour elle-même avant de recevoir le retrait de son accès comptent,
   * selon le droit qu'elle se connaissait, avec le refus de sa période que cette correction lève. Un ordinateur ou un membre retiré de l'équipe n'y a pas droit.
   */
  private isOwnWork(lot: JudgedLot, state: TeamState, ref: TeamOpRef): boolean {
    const isHours = (r: TeamRow): boolean => r.table === 'timesheets_entries' && r.kind !== 'purge';
    if (lot.scope.kind !== 'time' || !lot.rows.some(isHours) || lot.rows.some((r) => !isHours(r) && !(r.table === 'timesheets_visas' && r.kind === 'delete'))) return false;
    const then = lotAuthor(state, { ...ref, asKnown: true });
    if (!then.ok || then.author.personId === null || lot.rows.some((r) => r.key[1] !== then.author.personId)) return false;
    return judgeLot(lot, then.author, this.factsFor(lot, state)) === null;
  }

  isOut(scope: TeamScope, ref: OpRef): boolean {
    const seens = this.changes.register.seensOf(teamScopeKey(scope), ref);
    if (!seens) return false;
    const verdict = this.here().state.judge(refOf(scope, ref, seens));
    return !verdict.ok && (verdict.reason === 'removed' || verdict.reason === 'forked');
  }

  guards(table: string, column: string): boolean {
    return isGuarded(table, column);
  }

  /** Les lots dont l'auteur n'a plus, ou a de nouveau, les mêmes droits depuis ce lot de l'équipe. */
  reopened(lot: JudgedLot): { scope: string; deviceId: string; from: number }[] {
    // Rien n'a pu être jugé avant l'ouverture de l'équipe.
    if (lot.acts[0]?.kind === 'open' || lot.acts.every((act) => HARMLESS.has(act.kind))) return [];
    const { register } = this.changes;
    const here = this.here();
    const ops = this.changes.teamOps();
    const isLot = new Set(lot.refs.map((r) => `${r.deviceId} ${r.seq}`));
    const after = here.stateOf(ops);
    const before = here.stateOf(ops.filter((op) => !isLot.has(`${op.deviceId} ${op.seq}`)));
    const out: { scope: string; deviceId: string; from: number }[] = [];
    for (const { key, scope } of register.scopes()) {
      for (const [deviceId, { seq: last }] of register.heads(key)) {
        for (let seq = 1; seq <= last; seq++) {
          const seens = register.seensOf(key, { deviceId, seq });
          if (!seens) continue;
          const ref = refOf(scope, { deviceId, seq }, seens);
          if (standing(before, ref) === standing(after, ref)) continue;
          out.push({ scope: key, deviceId, from: seq });
          break;
        }
      }
    }
    return out;
  }

  private get changes(): TeamChanges {
    return teamChangesOf(this.s);
  }

  private here(): TeamHere {
    const here = teamHere(this.s);
    if (!here) throw new PosError('CONFLICT', 'Les règles de l’équipe ne sont pas encore prêtes sur cet ordinateur : réessayez dans un instant.');
    return here;
  }

  private factsFor(lot: JudgedLot, state: TeamState): RightsFacts {
    const { changes } = this;
    const scope = teamScopeKey(lot.scope);
    const memberOf = new Map(state.listDevices().map(({ device }) => [device.id, device.memberId]));
    const births = new Map<string, ReturnType<TeamChanges['birth']>>();
    const birth = (table: string, key: readonly (string | number)[]): ReturnType<TeamChanges['birth']> => {
      const id = JSON.stringify([table, key]);
      if (!births.has(id)) births.set(id, changes.catalog.byName.has(table) ? changes.birth(scope, table, key, lot) : null);
      return births.get(id)!;
    };
    return {
      // Ou par un autre ordinateur de la même personne, que l'auteur connaissait : après une restauration, elle redonne ses saisies sous une identité neuve.
      made: (id) => isMadeBy(id, lot.deviceId) || [...memberOf].some(([deviceId, memberId]) => memberId === lot.memberId && isMadeBy(id, deviceId) && isKnownTo(state, lot, deviceId)),
      known: (table, key) => birth(table, key) !== null,
      writer: (table, key) => memberOf.get(birth(table, key)?.deviceId ?? '') ?? null,
      // Le nom d'une personne n'est pas un identifiant : il se lit sur la ligne telle que l'auteur la voyait.
      value: (table, key, column) => (scope === TEAM && TEAM_TABLE_RULES[table] ? changes.seenBy(scope, table, key, lot)?.[column] : birth(table, key)?.row[column]) ?? null,
      itemType: (id) => {
        const type = birth('items', [id])?.row.type_key;
        return typeof type === 'string' ? type : null;
      },
      projectMethod: (id) => {
        const project = changes.seenBy(scope, 'projects', [id], lot);
        return project ? { key: String(project.method_key), version: String(project.method_version) } : null;
      },
      typeTraits: ({ key, version }) => this.traitsOf(this.definitionFor(lot, key, version)),
    };
  }

  /** La méthode telle que l'équipe la connaît ; une méthode fournie qu'elle n'a pas encore se lit ici. */
  private definitionFor(lot: JudgedLot, key: string, version: string): string | null {
    const shared = this.changes.seenBy(TEAM, 'method_versions', [key, version], lot)?.definition;
    if (typeof shared === 'string') return shared;
    return this.s.db.get<{ definition: string }>('SELECT definition FROM method_versions WHERE method_key = ? AND version = ?', key, version)?.definition ?? null;
  }

  private traitsOf(definition: string | null): ReadonlyMap<string, readonly string[]> | null {
    if (definition === null) return null;
    const known = this.traits.get(definition);
    if (known) return known;
    const traits = new Map((JSON.parse(definition) as MethodDefinition).objectTypes.map((t) => [t.key, t.traits]));
    this.traits.set(definition, traits);
    return traits;
  }
}

/** Dans la portée « équipe », ce que l'auteur savait de l'équipe est ce qu'il y avait reçu, et ses propres lots. */
const refOf = (scope: TeamScope, { deviceId, seq }: OpRef, { seen, teamSeen }: { seen: TeamSeen; teamSeen: TeamSeen }): TeamOpRef => ({
  deviceId,
  seq,
  scope,
  teamSeen: scope.kind === 'team' ? { ...seen, [deviceId]: seq } : teamSeen,
});

/** L'auteur de ce lot avait-il reçu l'inscription de cet ordinateur ? */
function isKnownTo(state: TeamState, lot: JudgedLot, deviceId: string): boolean {
  const { teamSeen } = refOf(lot.scope, lot.refs[0]!, lot);
  const verdict = state.judge({ deviceId, seq: 1, scope: { kind: 'team' }, teamSeen });
  return verdict.ok || verdict.reason !== 'unknown';
}

/** Tout ce qu'un verdict sait de l'auteur, comparable. */
function standing(state: TeamState, ref: TeamOpRef): string {
  const verdict = lotAuthor(state, ref);
  if (!verdict.ok) return verdict.reason;
  const { projects, otherNames, ...rest } = verdict.author;
  return JSON.stringify({ ...rest, projects: [...projects].sort(([a], [b]) => (a < b ? -1 : 1)), otherNames: [...otherNames].sort() });
}
