/** Réponses et envois gardés en mémoire : quelques-uns à la fois par personne. Les autres attendent, sans rien retenir. */
import type { ServerResponse } from 'node:http';
import { Refusal } from './refusal';

export class Slots {
  private readonly busy = new Map<string, number>();
  private readonly waiting = new Map<string, Set<() => void>>();

  constructor(private readonly most: number) {}

  /** Attend une place, puis travaille. Qui raccroche en attendant perd son tour. */
  async take<T>(key: string, res: ServerResponse, work: () => Promise<T>): Promise<T> {
    while (!res.destroyed && (this.busy.get(key) ?? 0) >= this.most) await this.turn(key, res);
    if (res.destroyed) throw new Refusal('absent');
    this.busy.set(key, (this.busy.get(key) ?? 0) + 1);
    try {
      return await work();
    } finally {
      const left = this.busy.get(key)! - 1;
      if (left > 0) this.busy.set(key, left);
      else this.busy.delete(key);
      for (const wake of [...(this.waiting.get(key) ?? [])]) wake();
    }
  }
  private turn(key: string, res: ServerResponse): Promise<void> {
    const queue = this.waiting.get(key) ?? new Set();
    this.waiting.set(key, queue);
    return new Promise((done) => {
      const wake = (): void => {
        res.off('close', wake);
        queue.delete(wake);
        if (queue.size === 0 && this.waiting.get(key) === queue) this.waiting.delete(key);
        done();
      };
      queue.add(wake);
      res.once('close', wake);
    });
  }
}
