/**
 * Service du module « activity » (BAO-21, étape 2) : la marque « vu jusqu'ici » de « Pour vous », propre au poste et au compte.
 * La clé du compte vient de la session (`access.status`), jamais d'un paramètre. Aucun événement ; aucune lecture de l'historique.
 */
import { PosError } from '../../../core/contracts/errors';
import type { ActivitySeen } from '../../../core/contracts/api/activity';
import type { ModuleContext } from '../types';

export const NO_ACCOUNT = 'Choisissez votre compte pour marquer « Pour vous » comme vu.';

export class ActivityService {
  constructor(private readonly ctx: ModuleContext) {}

  private get s() {
    return this.ctx.requireSession();
  }

  /** Clé du compte : `local` en espace individuel, identifiant du compte en équipe, `null` sans compte choisi. */
  private async key(): Promise<string | null> {
    const status = await this.ctx.app.call('access.status');
    if (!status.team) return 'local';
    return status.currentAccount?.id ?? null;
  }

  private read(key: string): number | null {
    const row = this.s.db.get<{ seq: number }>('SELECT seq FROM activity_seen WHERE account_key = ?', key);
    return row ? Number(row.seq) : null;
  }

  async seen(): Promise<ActivitySeen> {
    const key = await this.key();
    if (!key) return { available: false, seq: null };
    return { available: true, seq: this.read(key) };
  }

  /** La marque ne recule jamais : la plus grande des deux valeurs est gardée. */
  async markSeen(seq: number): Promise<ActivitySeen> {
    const key = await this.key();
    if (!key) throw new PosError('FORBIDDEN', NO_ACCOUNT);
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO activity_seen (account_key, seq, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (account_key) DO UPDATE SET seq = MAX(activity_seen.seq, excluded.seq), updated_at = excluded.updated_at`,
        key, seq, this.s.now(),
      );
    });
    return { available: true, seq: this.read(key) };
  }
}
