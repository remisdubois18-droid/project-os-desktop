/**
 * Service du module « activity » (BAO-21, étape 2) : la marque « vu jusqu'ici » de « Pour vous », propre au poste.
 * Aucun événement ; aucune lecture de l'historique.
 */
import type { ActivitySeen } from '../../../core/contracts/api/activity';
import type { ModuleContext } from '../types';

/** Clé des lignes de `activity_seen` : la table date d'avant D-428, la même valeur relit les marques déjà posées. */
const KEY = 'local';

export class ActivityService {
  constructor(private readonly ctx: ModuleContext) {}

  private get s() {
    return this.ctx.requireSession();
  }

  seen(): ActivitySeen {
    const row = this.s.db.get<{ seq: number }>('SELECT seq FROM activity_seen WHERE account_key = ?', KEY);
    return { seq: row ? Number(row.seq) : null };
  }

  /** La marque ne recule jamais : la plus grande des deux valeurs est gardée. */
  markSeen(seq: number): ActivitySeen {
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO activity_seen (account_key, seq, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (account_key) DO UPDATE SET seq = MAX(activity_seen.seq, excluded.seq), updated_at = excluded.updated_at`,
        KEY, seq, this.s.now(),
      );
    });
    return this.seen();
  }
}
