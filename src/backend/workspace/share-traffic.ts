/**
 * Un seul geste écrit à la fois sur un emplacement partagé (D-490), et ce qui a été relevé pendant ce temps ne sert pas : un autre écran
 * verrait des fichiers que la base ne connaît pas encore. Le règlement du carnet en est un. À l'intérieur d'une opération en plusieurs
 * étapes, rien n'est attendu : celui qui écrit dehors attend lui-même la fin de l'opération.
 */
import { awayFromQueue } from '../shared/call-place';
import type { WorkspaceSession } from './session';

export class ShareTraffic {
  private readonly writing = new Map<string, Promise<void>>();
  private readonly turns = new Map<string, number>();

  /** Nombre d'écritures finies sur cet emplacement. */
  turn(location: string): number {
    return this.turns.get(location) ?? 0;
  }
  busy(location: string): boolean {
    return this.writing.has(location);
  }
  async quiet(location: string): Promise<void> {
    for (let busy; (busy = this.writing.get(location)) !== undefined; ) await awayFromQueue(() => busy!);
  }
  async write<T>(locations: readonly string[], inBatch: boolean, work: () => Promise<T>): Promise<T> {
    const mine = [...new Set(locations)];
    if (inBatch) return this.counted(mine, work);
    while (mine.some((l) => this.writing.has(l))) for (const l of mine) await this.quiet(l);
    let done = (): void => undefined;
    const busy = new Promise<void>((free) => (done = free));
    for (const l of mine) this.writing.set(l, busy);
    try {
      return await this.counted(mine, work);
    } finally {
      for (const l of mine) this.writing.delete(l);
      done();
    }
  }
  private async counted<T>(locations: readonly string[], work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } finally {
      for (const l of locations) this.turns.set(l, this.turn(l) + 1);
    }
  }
}

export const shareTrafficOf = (s: WorkspaceSession): ShareTraffic => s.service('share-traffic', () => new ShareTraffic());
