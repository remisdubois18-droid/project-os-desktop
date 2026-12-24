/**
 * Les règles de l'équipe, telles que le relevé des changements (D-532) les demande : chaque geste d'ici est jugé avant d'être enregistré, chaque lot
 * reçu avant d'être montré, par la même fonction (`judgeLot`, D-535).
 */
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAct, type TeamScope, type TeamSeen } from '../../../../core/contracts/team';
import { BUILTIN_METHODS } from '../../../../core/methods/builtin';
import type { TeamActOp, TeamOpRef, TeamRefusal, TeamState } from '../../../../core/team/acts';
import { knewOp, type OpRef } from '../../../../core/team/merge';
import { lotAuthor } from '../../../../core/team/rights/author';
import { judgeLot, refusalMessage, type MethodFacts, type RightsFacts } from '../../../../core/team/rights/judge';
import { isGuarded, TEAM_TABLE_RULES } from '../../../../core/team/rights/tables';
import type { WorkspaceSession } from '../../../workspace/session';
import { viewpoint, type JudgedLot, type Reopened, type TeamChanges, type TeamLaw } from '../changes/engine';
import { foldRow, type Write } from '../changes/fold';
import { isMadeBy, keyText } from '../changes/register';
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
const HARMLESS: ReadonlySet<TeamAct['kind']> = new Set(['open', 'member-add', 'device-add', 'key-turn', 'rename']);
const TEAM = 'team';

const BUILTIN = new Map(BUILTIN_METHODS.map((m) => [keyText([m.key, m.version]), readMethod(() => m)]));

export function teamLawOf(session: WorkspaceSession): TeamLaw {
  return new RightsLaw(session);
}

class RightsLaw implements TeamLaw {
  /** Méthodes déjà lues, par leur contenu. */
  private readonly methods = new Map<string, MethodFacts | null>();
  constructor(private readonly s: WorkspaceSession) {}

  judge(lot: JudgedLot): string | null {
    // Les actes d'un lot se jugent dans l'état de l'équipe, un par un ; ici, seules comptent les lignes.
    if (lot.rows.length === 0) return null;
    const { state } = this.here();
    const ref = refOf(lot.scope, lot.refs[0]!, lot);
    const verdict = lotAuthor(state, ref, this.informed(ref, lot));
    if (!verdict.ok) return TEAM_REFUSALS[verdict.reason];
    const refusal = judgeLot(lot, verdict.author, this.factsFor(lot, state));
    return refusal && refusalMessage(refusal);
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

  mayBear(scope: TeamScope, ref: OpRef): boolean {
    const seens = this.changes.register.seensOf(teamScopeKey(scope), ref);
    const verdict = seens && this.here().state.judge(refOf(scope, ref, seens));
    return !!verdict && (verdict.ok || !['unknown', 'removed', 'forked'].includes(verdict.reason));
  }

  /** Les lots dont l'auteur n'a plus, ou a de nouveau, les mêmes droits depuis ce lot de l'équipe. */
  reopened(lot: JudgedLot): Reopened[] {
    // Rien n'a pu être jugé avant l'ouverture de l'équipe.
    if (lot.acts.length === 0 || lot.acts[0]!.kind === 'open') return [];
    // Un acte sans effet vient avant ce qui en dépend, sauf d'un ordinateur en double : ses lots ne s'attendent plus.
    const isLate = lot.refs.at(-1)!.seq >= (this.here().state.forkedFrom(TEAM, lot.deviceId) ?? Infinity);
    if (!isLate && lot.acts.every((act) => HARMLESS.has(act.kind))) return [];
    const isLot = new Set(lot.refs.map((r) => `${r.deviceId} ${r.seq}`));
    return this.between(this.changes.teamOps().filter((op) => !isLot.has(`${op.deviceId} ${op.seq}`)));
  }
  between(ops: readonly TeamActOp[]): Reopened[] {
    const { register } = this.changes;
    const here = this.here();
    const after = here.stateOf(this.changes.teamOps());
    const before = here.stateOf(ops);
    const out: Reopened[] = [];
    for (const { key, scope } of register.scopes()) {
      for (const [deviceId, { seq: last }] of register.heads(key)) {
        for (let seq = 1; seq <= last; seq++) {
          const seens = register.seensOf(key, { deviceId, seq });
          if (!seens) continue;
          const ref = refOf(scope, { deviceId, seq }, seens);
          const informed = this.informed(ref, seens);
          if (standing(before, ref, informed) === standing(after, ref, informed)) continue;
          out.push({ scope: key, deviceId, from: seq });
          break;
        }
      }
    }
    return out;
  }

  /** Ce que l'auteur savait de l'équipe, avec ce que savaient les lots qu'il cite, tous reçus avant le sien. Un programme honnête l'écrit déjà en entier. */
  private informed(ref: TeamOpRef, { seen }: { seen: TeamSeen }): TeamSeen {
    const team: Record<string, number> = { ...ref.teamSeen };
    if (ref.scope.kind !== 'team') this.follow(teamScopeKey(ref.scope), { ...seen }, (seens) => raise(team, seens.teamSeen));
    this.follow(TEAM, team, () => undefined);
    return team;
  }
  /** Complète `heads` de ce que citent les lots cités, jusqu'au bout ; les listes d'un ordinateur ne reculent jamais, son dernier lot suffit. */
  private follow(scope: string, heads: Record<string, number>, each: (seens: { seen: TeamSeen; teamSeen: TeamSeen }) => void): void {
    const { register } = this.changes;
    const left = new Set(Object.keys(heads));
    for (const deviceId of left) {
      left.delete(deviceId);
      const seens = register.seensOf(scope, { deviceId, seq: heads[deviceId]! });
      if (!seens) continue;
      each(seens);
      for (const id of raise(heads, seens.seen)) left.add(id);
    }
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
      seen: (table, key) => {
        const row = changes.seenBy(scope, table, key, lot);
        if (row) return row;
        return changes.register.writes(scope, table, keyText(key)).some((w) => w.kind === 'insert' && knewOp(viewpoint(scope, lot), w)) ? 'gone' : null;
      },
      itemType: (id) => {
        const type = birth('items', [id])?.row.type_key;
        return typeof type === 'string' ? type : null;
      },
      projectMethod: (id) => {
        const project = changes.seenBy(scope, 'projects', [id], lot);
        return project && this.methodOf(lot, id, String(project.method_key), String(project.method_version));
      },
    };
  }

  /**
   * La méthode du projet. Fournie avec Project OS, elle se lit dans le logiciel. Une autre a le contenu qu'avait la personne responsable en la
   * choisissant pour ce projet : deux membres peuvent envoyer chacun le leur sous le même numéro.
   */
  private methodOf(lot: JudgedLot, projectId: string, key: string, version: string): MethodFacts | null {
    const id = keyText([key, version]);
    const builtin = BUILTIN.get(id);
    if (builtin) return builtin;
    const { register } = this.changes;
    const scope = teamScopeKey(lot.scope);
    const chosen = this.setBy(lot, 'projects', keyText([projectId]), 'method_version');
    const seens = chosen && register.seensOf(scope, chosen);
    // Un lot qui tait un lot de l'équipe dont dépend ce choix ne se rejugerait pas avec lui : il n'a pas de méthode connue.
    if (!seens || Object.entries(seens.teamSeen).some(([deviceId, seq]) => (lot.teamSeen[deviceId] ?? 0) < seq)) return null;
    // La sienne d'abord : une autre, datée d'avant, a pu lui arriver entre-temps.
    const own = register.writes(TEAM, 'method_versions', id).find((w) => w.kind === 'insert' && w.deviceId === chosen.deviceId && w.stamp < chosen.stamp && w.seq <= (seens.teamSeen[w.deviceId] ?? 0));
    const cell = own?.cells.find((c) => c.column === 'definition');
    const definition = cell ? ('large' in cell ? register.text(cell.large) : cell.value) : this.changes.seenBy(TEAM, 'method_versions', [key, version], { scope: lot.scope, refs: [chosen], stamp: chosen.stamp, ...seens })?.definition;
    return typeof definition === 'string' ? this.factsOf(definition) : null;
  }

  /** Le lot qui a donné à cette colonne, dans la portée du geste, la valeur que son auteur voyait ; `null` : il n'en voyait pas. */
  private setBy(lot: JudgedLot, table: string, key: string, column: string): Write | null {
    const { register, catalog } = this.changes;
    const at = viewpoint(teamScopeKey(lot.scope), lot);
    const writes = register.writes(teamScopeKey(lot.scope), table, key).filter((w) => knewOp(at, w));
    const stamp = foldRow(catalog.byName.get(table)!, writes, register.text).since.get(column);
    return writes.find((w) => w.stamp === stamp) ?? null;
  }

  private factsOf(definition: string): MethodFacts | null {
    let facts = this.methods.get(definition);
    if (facts === undefined) this.methods.set(definition, (facts = readMethod(() => JSON.parse(definition))));
    return facts;
  }
}

/** `null` : contenu illisible. Il ne doit jamais arrêter le jugement des lots suivants. */
function readMethod(read: () => unknown): MethodFacts | null {
  try {
    const { objectTypes, views } = read() as { objectTypes: Record<string, unknown>[]; views: Record<string, unknown>[] };
    const lists = (of: Record<string, unknown>[], column: string): Map<string, readonly string[]> => {
      const all = of.map((x): [string, string[]] => [x.key as string, x[column] as string[]]);
      if (!all.every(([key, list]) => typeof key === 'string' && Array.isArray(list) && list.every((v) => typeof v === 'string'))) throw new Error('Méthode illisible.');
      return new Map(all);
    };
    return { traits: lists(objectTypes, 'traits'), boards: lists(views.filter((v) => v.kind === 'kanban'), 'typeKeys') };
  } catch {
    return null;
  }
}

/** Dans la portée « équipe », ce que l'auteur savait de l'équipe est ce qu'il y avait reçu, et ses propres lots. */
const refOf = (scope: TeamScope, { deviceId, seq }: OpRef, { seen, teamSeen }: { seen: TeamSeen; teamSeen: TeamSeen }): TeamOpRef => ({
  deviceId,
  seq,
  scope,
  teamSeen: scope.kind === 'team' ? { ...seen, [deviceId]: seq } : teamSeen,
});

/** Avance `heads` là où `more` va plus loin ; rend les ordinateurs avancés. */
function raise(heads: Record<string, number>, more: TeamSeen): string[] {
  const further = Object.entries(more).filter(([id, seq]) => seq > (heads[id] ?? 0));
  for (const [id, seq] of further) heads[id] = seq;
  return further.map(([id]) => id);
}

/** L'auteur de ce lot avait-il reçu l'inscription de cet ordinateur ? */
function isKnownTo(state: TeamState, lot: JudgedLot, deviceId: string): boolean {
  const { teamSeen } = refOf(lot.scope, lot.refs[0]!, lot);
  const verdict = state.judge({ deviceId, seq: 1, scope: { kind: 'team' }, teamSeen });
  return verdict.ok || verdict.reason !== 'unknown';
}

/** Tout ce qu'un verdict sait de l'auteur, comparable. */
function standing(state: TeamState, ref: TeamOpRef, informed: TeamSeen): string {
  const verdict = lotAuthor(state, ref, informed);
  if (!verdict.ok) return verdict.reason;
  const { projects, names, otherNames, ...rest } = verdict.author;
  return JSON.stringify({ ...rest, projects: [...projects].sort(([a], [b]) => (a < b ? -1 : 1)), names: [...names].sort(), otherNames: [...otherNames].sort() });
}
