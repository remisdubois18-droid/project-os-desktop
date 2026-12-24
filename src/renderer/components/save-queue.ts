/**
 * File d'enregistrement d'un écran qui enregistre tout seul (essais D-576, rapports D-577), sans React. L'écran montre tout de suite le
 * geste ; les écritures partent l'une après l'autre, chacune avec la version rendue par la précédente. L'état en cours est tenu fiche par
 * fiche : passer de l'une à l'autre n'en perd aucun. Après un refus, l'état enregistré revient et les gestes déjà en file sur cette fiche
 * ne passent pas par-dessus.
 */
export interface Saved {
  id: string;
  rev: number;
}

interface Draft<T extends Saved> {
  /** Ce que l'écran montre, avec la dernière version enregistrée. */
  value: T;
  waiting: number;
  dropped: boolean;
}

export class SaveQueue<T extends Saved> {
  /** Dernière écriture refusée ; un nouveau geste l'efface. */
  refused: unknown = null;
  /** Fiche du refus, tant que personne n'en a tenu compte. */
  private refusedId: string | null = null;
  private readonly drafts = new Map<string, Draft<T>>();
  private tail: Promise<void> = Promise.resolve();

  constructor(
    private readonly save: (s: T) => Promise<T>,
    private readonly changed: (event: 'draft' | 'refused') => void,
  ) {}

  private draftOf(saved: T): Draft<T> | null {
    const d = this.drafts.get(saved.id);
    return d && (d.waiting > 0 || d.value.rev > saved.rev) ? d : null;
  }

  /** Fiche à montrer : le geste en cours, sinon ce qui est enregistré. */
  shown(saved: T): T {
    return this.draftOf(saved)?.value ?? saved;
  }

  change(saved: T, patch: Partial<T>): void {
    const draft: Draft<T> = this.draftOf(saved) ?? { value: saved, waiting: 0, dropped: false };
    const next = { ...draft.value, ...patch };
    draft.value = next;
    draft.waiting += 1;
    this.drafts.set(saved.id, draft);
    this.refused = null;
    this.refusedId = null;
    this.changed('draft');
    this.tail = this.tail.then(() => this.write(draft, next));
  }

  private async write(draft: Draft<T>, next: T): Promise<void> {
    let event: 'draft' | 'refused' = 'draft';
    try {
      if (draft.dropped) return;
      const r = await this.save({ ...next, rev: draft.value.rev });
      // Un geste plus récent est peut-être déjà à l'écran : seule la version enregistrée y change.
      draft.value = { ...draft.value, rev: r.rev };
    } catch (e) {
      draft.dropped = true;
      if (this.drafts.get(next.id) === draft) this.drafts.delete(next.id);
      this.refused = e;
      this.refusedId = next.id;
      event = 'refused';
    } finally {
      draft.waiting -= 1;
      this.changed(event);
    }
  }

  /** Attend la fin des écritures ; `refused` dit, une seule fois, celle de cette fiche qui n'est pas passée : l'écran montre depuis l'état enregistré. */
  settled(id?: string): Promise<{ refused: unknown }> {
    return this.tail.then(() => {
      if (id === undefined || this.refusedId !== id) return { refused: null };
      this.refusedId = null;
      return { refused: this.refused };
    });
  }
}
