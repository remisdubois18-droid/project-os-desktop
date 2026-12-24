/**
 * Ce qui a été lu de chaque projet, gardé tant que rien n'y change (D-614) : après une écriture, seul le projet touché est relu. Une lecture
 * commencée avant une écriture sert à l'écran mais n'est pas gardée. Sans React ni appel : l'écran prévient et donne la lecture.
 */
import type { ChangeNotice } from '../../../core/contracts/entities';

export class ProjectCache<T> {
  private readonly known = new Map<string, T>();
  private readonly writes = new Map<string, number>();
  private everywhere = 0;

  private mark = (projectId: string) => `${this.everywhere} ${this.writes.get(projectId) ?? 0}`;

  /** Un changement sans projet (méthode, personne…) peut toucher tous les projets. */
  changed(notices: readonly Pick<ChangeNotice, 'projectId'>[]): void {
    for (const { projectId } of notices) {
      if (projectId === null) this.forgetAll();
      else {
        this.writes.set(projectId, (this.writes.get(projectId) ?? 0) + 1);
        this.known.delete(projectId);
      }
    }
  }

  forgetAll(): void {
    this.everywhere += 1;
    this.known.clear();
  }

  async get(projectId: string, read: () => Promise<T>): Promise<T> {
    const before = this.known.get(projectId);
    if (before !== undefined) return before;
    const mark = this.mark(projectId);
    const fresh = await read();
    if (this.mark(projectId) === mark) this.known.set(projectId, fresh);
    return fresh;
  }
}
