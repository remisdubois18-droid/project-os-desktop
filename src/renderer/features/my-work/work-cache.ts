/**
 * Ce que « Mon travail » a lu de chaque projet (D-621) : après une écriture, seul le projet touché est relu, avec ceux dont un élément
 * dépend de lui. Même règle que « Toutes les tâches » (D-614) : la mémoire vit avec l'écran, jamais d'une visite à l'autre.
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { ProjectCache } from '../../api/project-cache';

type Notice = Pick<ChangeNotice, 'projectId' | 'entityKind'>;

export class WorkCache<T> {
  private readonly cache = new ProjectCache<T>();
  /** Autres projets dont la dernière lecture d'un projet dépend (dates et états des éléments attendus ou qui attendent). */
  private readonly others = new Map<string, ReadonlySet<string>>();
  private readonly writtenAt = new Map<string, number>();
  /** Projets lus depuis leur dernier changement de fiche. */
  private readonly seen = new Set<string>();
  private writes = 0;

  changed(notices: readonly Notice[]): void {
    // Un lien neuf peut relier un projet qui ne dépendait d'aucun autre.
    if (notices.some((n) => n.entityKind === 'link')) return this.forgetAll();
    // Un projet qui n'était pas lu (sorti de la corbeille, reçu) rend visibles des liens que les autres ne montraient pas.
    const back = notices.some((n) => n.entityKind === 'project' && n.projectId !== null && !this.seen.has(n.projectId));
    for (const n of notices) if (n.entityKind === 'project' && n.projectId !== null) this.seen.delete(n.projectId);
    if (back) return this.forgetAll();
    this.writes += 1;
    const touched = new Set(notices.flatMap((n) => (n.projectId === null ? [] : [n.projectId])));
    for (const id of touched) this.writtenAt.set(id, this.writes);
    const dependents = [...this.others].filter(([, ids]) => [...ids].some((id) => touched.has(id))).map(([projectId]) => ({ projectId, entityKind: 'item' as const }));
    this.cache.changed([...notices, ...dependents]);
  }

  forgetAll(): void {
    this.cache.forgetAll();
  }

  /** `read` rend la valeur, les autres projets dont elle dépend, et si elle est complète : une lecture en échec est refaite à la suivante. */
  async get(projectId: string, key: string, read: () => Promise<{ value: T; others: ReadonlySet<string>; whole: boolean }>): Promise<T> {
    this.seen.add(projectId);
    let whole = true;
    return this.cache.get(
      projectId,
      async () => {
        const start = this.writes;
        const fresh = await read();
        this.others.set(projectId, fresh.others);
        whole = fresh.whole && ![...fresh.others].some((id) => (this.writtenAt.get(id) ?? 0) > start);
        return fresh.value;
      },
      { key, keep: () => whole },
    );
  }
}
