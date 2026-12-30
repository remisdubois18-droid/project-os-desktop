/** Fermer ce qui a été écrit ici, lot après lot : ce qui part vers l'équipe est chiffré avec la clé de sa portée et signé par cet ordinateur. */
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, teamScopeKey, type TeamScope } from '../../../../core/contracts/team';
import type { WorkspaceSession } from '../../../workspace/session';
import { sealOp } from '../keys/envelope';
import type { DeviceIdentity } from '../keys/identity';
import type { ScopeKey } from '../keys/scope-keys';
import type { TeamChanges, Unsealed } from './engine';

/** Travail d'une part : au-delà, les gestes de la personne passent avant la suite (D-1323). */
const PART_MS = 100;

export interface SealingHooks {
  identity(): DeviceIdentity | null;
  isIn(): boolean;
  /** Clé en service d'une portée ; `null` : elle manque ici. */
  current(scope: TeamScope): ScopeKey | null;
  /** Les clés changent : seule la portée « équipe » se ferme encore. */
  isRenewing(): boolean;
  /** Des lots de l'équipe viennent d'être fermés. */
  teamSealed(): void;
}

export class Sealing {
  constructor(
    private readonly s: Pick<WorkspaceSession, 'tx'>,
    private readonly changes: TeamChanges,
    private readonly hooks: SealingHooks,
  ) {}

  /** Tout ce qui peut l'être, d'une traite : la clé d'une portée peut manquer, le temps qu'un administrateur la remette. */
  all(): void {
    while (this.some());
  }
  /**
   * Une part de ce travail, enregistrée d'un coup ; vrai : il en reste. Des milliers de changements faits hors ligne se fermaient d'une traite, un
   * enregistrement par lot : rien ne répondait pendant ce temps.
   */
  some(): boolean {
    const identity = this.hooks.identity();
    if (!identity || !this.hooks.isIn()) return false;
    const next = (): Unsealed | null => this.changes.nextToSeal((scope) => this.keyOf(scope) !== null);
    const first = next();
    if (!first) return false;
    const until = performance.now() + PART_MS;
    return this.s.tx(() => {
      for (let lot: Unsealed | null = first; lot; lot = next()) {
        if (lot !== first && performance.now() >= until) return true;
        this.seal(lot, this.keyOf(lot.scope)!, identity);
        if (lot.scope.kind === 'team') this.hooks.teamSealed();
      }
      return false;
    });
  }

  /** Les lots de l'équipe, même pendant un geste en plusieurs étapes. */
  team(key: ScopeKey, identity: DeviceIdentity | null = this.hooks.identity()): void {
    if (!identity) return;
    for (let next = this.changes.nextTeamToSeal(); next; next = this.changes.nextTeamToSeal()) this.seal(next, key, identity);
    this.hooks.teamSealed();
  }
  /** Ceux d'un projet, après ceux de l'équipe. */
  scope(scope: TeamScope): void {
    const identity = this.hooks.identity();
    const key = identity && this.hooks.current(scope);
    const team = key && this.hooks.current({ kind: 'team' });
    if (!identity || !team) return;
    this.s.tx(() => {
      this.team(team, identity);
      for (let next = this.changes.nextIn(scope); next; next = this.changes.nextIn(scope)) this.seal(next, key, identity);
    });
  }

  private keyOf(scope: TeamScope): ScopeKey | null {
    return scope.kind === 'team' || !this.hooks.isRenewing() ? this.hooks.current(scope) : null;
  }
  private seal({ scope, header, op }: Unsealed, { keyId, key }: ScopeKey, identity: DeviceIdentity): void {
    const sealed = sealOp(identity, { format: TEAM_ENVELOPE_FORMAT, version: TEAM_ENVELOPE_VERSION, teamId: identity.teamId, ...header, keyId }, op, key);
    this.changes.sealed(teamScopeKey(scope), header.seq, sealed.sha256, sealed.bytes.toString('utf8'));
  }
}
