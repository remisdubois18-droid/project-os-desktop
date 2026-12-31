/**
 * Ce que des collègues ont changé et que la personne n'a pas encore vu sur cet ordinateur (D-1207, D-1482) : le dernier lot vu de chaque ordinateur de
 * l'équipe, gardé ici sous un nom à lui. Les changements eux-mêmes se relisent dans les envois signés.
 */
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';
import { NO_TEAM_HISTORY, TEAM_HISTORY_SERVICE, type TeamHistory, type TeamWrite } from '../../core/team/history';
import type { WorkspaceSession } from './session';

const headsSchema = z.record(z.string(), z.number().int().nonnegative());
const headsOf = (text: string): Record<string, number> | null => {
  try {
    return headsSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
};

export class TeamNews {
  constructor(
    private readonly s: WorkspaceSession,
    /** Nom du repère dans les réglages de l'Espace de travail. */
    private readonly key: string,
  ) {}

  get history(): TeamHistory {
    return this.s.service<TeamHistory>(TEAM_HISTORY_SERVICE, () => NO_TEAM_HISTORY);
  }

  /** Déjà vu ici, ou fait avant l'entrée de cet ordinateur dans l'équipe. */
  seen(): (w: TeamWrite) => boolean {
    const seen = headsOf(this.s.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', this.key)?.value ?? '') ?? {};
    const entry = this.history.knownAtEntry();
    return (w) => w.seq <= Math.max(seen[w.deviceId] ?? 0, entry[w.deviceId] ?? 0);
  }
  /** Le repère à rendre avec les changements : ce qui arrive ensuite reste à voir. */
  mark(): string {
    return JSON.stringify(this.history.received());
  }
  /** « J'ai vu », jusqu'à ce repère. */
  markSeen(to: string): void {
    const heads = headsOf(to);
    if (!heads) throw new PosError('VALIDATION', 'Ce repère ne se lit pas. Fermez « Rappels », puis rouvrez-le.');
    this.keep(heads);
  }
  /** Une mise à jour ne redit pas ce qui était déjà là : le premier repère est posé à l'ouverture. */
  start(): void {
    if (this.s.db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', this.key) === undefined) this.keep(this.history.received());
  }
  private keep(heads: Record<string, number>): void {
    this.s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', this.key, JSON.stringify(heads));
  }
}
