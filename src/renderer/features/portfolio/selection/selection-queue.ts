/**
 * File d'enregistrement des essais (D-576), sans React. L'écran montre tout de suite le geste ; les écritures partent l'une après
 * l'autre, chacune avec la version rendue par la précédente. L'état en cours est tenu essai par essai : passer de l'un à l'autre n'en
 * perd aucun. Après un refus, l'état enregistré revient et les gestes déjà en file sur cet essai ne passent pas par-dessus.
 */
import type { PortfolioSelection } from '../../../../core/contracts/api/portfolio-selection';

export type SelectionPatch = Partial<Pick<PortfolioSelection, 'name' | 'budget' | 'currency' | 'loadDays' | 'note' | 'entries'>>;

interface Draft {
  /** Ce que l'écran montre, avec la dernière version enregistrée. */
  value: PortfolioSelection;
  waiting: number;
  dropped: boolean;
}

export class SelectionQueue {
  /** Dernière écriture refusée ; un nouveau geste l'efface. */
  refused: unknown = null;
  private readonly drafts = new Map<string, Draft>();
  private tail: Promise<void> = Promise.resolve();

  constructor(
    private readonly save: (s: PortfolioSelection) => Promise<PortfolioSelection>,
    private readonly changed: (event: 'draft' | 'refused') => void,
  ) {}

  private draftOf(saved: PortfolioSelection): Draft | null {
    const d = this.drafts.get(saved.id);
    return d && (d.waiting > 0 || d.value.rev > saved.rev) ? d : null;
  }

  /** Essai à montrer : le geste en cours, sinon ce qui est enregistré. */
  shown(saved: PortfolioSelection): PortfolioSelection {
    return this.draftOf(saved)?.value ?? saved;
  }

  change(saved: PortfolioSelection, patch: SelectionPatch): void {
    const draft = this.draftOf(saved) ?? { value: saved, waiting: 0, dropped: false };
    const next = { ...draft.value, ...patch };
    draft.value = next;
    draft.waiting += 1;
    this.drafts.set(saved.id, draft);
    this.refused = null;
    this.changed('draft');
    this.tail = this.tail.then(() => this.write(draft, next));
  }

  private async write(draft: Draft, next: PortfolioSelection): Promise<void> {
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
      event = 'refused';
    } finally {
      draft.waiting -= 1;
      this.changed(event);
    }
  }

  /** Attend la fin des écritures ; `refused` dit celle qui n'est pas passée. */
  settled(): Promise<{ refused: unknown }> {
    return this.tail.then(() => ({ refused: this.refused }));
  }
}
