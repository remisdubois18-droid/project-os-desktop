/** D-576 — enregistrement des essais à chaque geste : aucun geste perdu en passant d'un essai à l'autre, un refus n'est jamais recouvert. */
import { describe, expect, it } from 'vitest';
import type { PortfolioSelection } from '../../src/core/contracts/api/portfolio-selection';
import { SaveQueue } from '../../src/renderer/components/save-queue';

const essai = (id: string): PortfolioSelection => ({ id, rev: 1, name: id, budget: 0, currency: '€', loadDays: null, note: '', entries: [], archivedAt: null }) as unknown as PortfolioSelection;

/** Partie locale simulée : version contrôlée ; chaque réponse attend `next()`. */
function store(...ids: string[]) {
  const rows = new Map(ids.map((id) => [id, essai(id)]));
  const gates: (() => void)[] = [];
  const save = async (s: PortfolioSelection) => {
    await new Promise<void>((r) => gates.push(r));
    if (rows.get(s.id)!.rev !== s.rev) throw new Error('CONFLICT');
    const r = { ...s, rev: s.rev + 1 };
    rows.set(s.id, r);
    return r;
  };
  const next = async () => {
    for (let i = 0; i < 20 && gates.length === 0; i += 1) await Promise.resolve();
    gates.shift()?.();
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  };
  return { rows, save, next };
}

describe('file d’enregistrement des essais (D-576)', () => {
  it('A modifié, puis B avant la réponse de A : les deux sont enregistrés', async () => {
    const db = store('A', 'B');
    const q = new SaveQueue(db.save, () => undefined);
    const [a, b] = [essai('A'), essai('B')];
    q.change(a, { budget: 10 });
    q.change(b, { budget: 20 });
    q.change(a, { name: 'A2' });
    expect([q.shown(a).budget, q.shown(a).name, q.shown(b).budget]).toEqual([10, 'A2', 20]);
    for (let i = 0; i < 3; i += 1) await db.next();
    expect(await q.settled('A')).toEqual({ refused: null });
    expect([db.rows.get('A')!.budget, db.rows.get('A')!.name, db.rows.get('B')!.budget]).toEqual([10, 'A2', 20]);
    // Sans relecture, l'écran garde ce qui vient d'être enregistré.
    expect([q.shown(a).rev, q.shown(b).rev]).toEqual([3, 2]);
  });

  it('refus : l’état enregistré revient, le geste suivant en file ne passe pas par-dessus, l’autre essai n’est pas touché', async () => {
    const db = store('A', 'B');
    db.rows.set('A', { ...essai('A'), rev: 7, budget: 99 });
    const events: string[] = [];
    const q = new SaveQueue(db.save, (e) => events.push(e));
    const a = essai('A');
    q.change(a, { budget: 10 });
    q.change(a, { budget: 11 });
    q.change(essai('B'), { budget: 5 });
    await db.next();
    await db.next();
    expect(await q.settled('B')).toEqual({ refused: null });
    expect((await q.settled('A')).refused).toBeInstanceOf(Error);
    // Dit une fois : ensuite l'écran montre l'état enregistré, qui s'exporte.
    expect(await q.settled('A')).toEqual({ refused: null });
    expect(events).toContain('refused');
    expect([db.rows.get('A')!.budget, db.rows.get('B')!.budget, q.shown(a).budget]).toEqual([99, 5, 0]);
    // Relu, l'essai se modifie de nouveau et l'erreur disparaît.
    q.change(db.rows.get('A')!, { budget: 12 });
    await db.next();
    expect(await q.settled('A')).toEqual({ refused: null });
    expect(db.rows.get('A')!.budget).toBe(12);
  });
});
