/**
 * Ce qui a été lu de chaque projet, gardé tant que rien n'y change (D-614) : après une écriture, seul le projet touché est relu. Une lecture
 * commencée avant une écriture sert à l'écran mais n'est pas gardée. Sans React ni appel : l'écran prévient et donne la lecture.
 * Avec `key`, ce dont la lecture dépend en plus du projet (jour, personne, semaine…) : une autre clé la refait. `keep` : une lecture
 * incomplète sert à l'écran et sera refaite à la relecture suivante.
 */
import type { ChangeNotice } from '../../core/contracts/entities';

export class ProjectCache<T> {
  private readonly known = new Map<string, { key: string; value: T }>();
  private readonly writes = new Map<string, number>();
  private everywhere = 0;

  private mark = (projectId: string) => `${this.everywhere} ${this.writes.get(projectId) ?? 0}`;

  /** Un changement sans projet (méthode, personne…), ou de l'espace, peut toucher tous les projets. */
  changed(notices: readonly Pick<ChangeNotice, 'projectId' | 'entityKind'>[]): void {
    for (const { projectId, entityKind } of notices) {
      if (projectId === null || entityKind === 'workspace') this.forgetAll();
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

  async get(projectId: string, read: () => Promise<T>, { key = '', keep = () => true }: { key?: string; keep?: (value: T) => boolean } = {}): Promise<T> {
    const before = this.known.get(projectId);
    if (before?.key === key) return before.value;
    const mark = this.mark(projectId);
    const fresh = await read();
    if (this.mark(projectId) === mark && keep(fresh)) this.known.set(projectId, { key, value: fresh });
    return fresh;
  }
}
