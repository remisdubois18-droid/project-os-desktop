/**
 * T12a — chemins d'événement (statique, sur les sources : les essais du projet node n'importent aucun .tsx). Réveillent les règles : le rangement
 * (glisser-déposer, Alt+flèches, menu : un seul point, `place`), l'ajout rapide, la pose d'étiquette (fiche et fenêtre des étiquettes) et la case
 * « Terminé » (T11), et le dépôt qui change le statut (l3-6, D-293 : `use-status-follow.ts`, une fois, après les écritures). Ne réveillent aucune règle : les gestes groupés de T5, la copie (T5, T6c), le collage, la restauration d'une carte, le tri de T6b
 * et son annulation, un bouton de T11, ce qu'un poste reçoit d'un autre poste. Dit dans le guide.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = 'src/renderer/features/projects/views';
const read = (f: string): string => readFileSync(join(DIR, f), 'utf8');
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

describe('T12a : chemins qui réveillent les règles', () => {
  it('le rangement d’une carte (glisser-déposer, Alt+flèches, menu) publie « arrivée », une seule fois, dans `place` après l’écriture réussie', () => {
    const view = read('kanban-card-moves.ts');
    expect(count(view, /publishCardMoved\(/g)).toBe(1);
    const place = view.slice(view.indexOf('const place = async'), view.indexOf('const failure ='));
    expect(place).toContain("await call('board.placeCard'");
    expect(place.indexOf("await call('board.placeCard'")).toBeLessThan(place.indexOf('publishCardMoved('));
    expect(place.indexOf('publishCardMoved(')).toBeLessThan(place.indexOf('return true'));
  });
  it('l3-6 (D-293) : un dépôt qui change le statut publie « arrivée » une seule fois, dans `use-status-follow.ts`, après `items.transition` réussi ; jamais deux pour un même dépôt', () => {
    const follow = read('use-status-follow.ts');
    expect(count(follow, /publishCardMoved\(/g)).toBe(1);
    const execute = follow.slice(follow.indexOf('const execute = async'), follow.indexOf('const start = async'));
    // DATA-N10 (D-420) : passage et rangement écrits dans un même lot (`withBatch`), la publication vient après le lot.
    expect(execute).toContain("await inBatch('items.transition'");
    expect(execute).toContain("await inBatch('board.placeCard'");
    expect(execute.indexOf('withBatch(')).toBeLessThan(execute.indexOf("await inBatch('items.transition'"));
    expect(execute.indexOf("await inBatch('items.transition'")).toBeLessThan(execute.indexOf('publishCardMoved('));
    expect(execute.indexOf("await inBatch('board.placeCard'")).toBeLessThan(execute.indexOf('publishCardMoved('));
    expect(execute.indexOf('publishCardMoved(')).toBeLessThan(execute.indexOf('return true'));
    // Un refus (`fail`) rend la main avant toute publication.
    expect(execute.indexOf('fail(req, option, reasons);')).toBeLessThan(execute.indexOf('publishCardMoved('));
    // Le dépôt qui change le statut ne passe pas par `place` : la vue n'en publie pas une seconde.
    const view = read('KanbanView.tsx');
    expect(view.slice(view.indexOf('onDone: (itemId) =>'), view.indexOf('onClosed:'))).not.toMatch(/publishCardMoved\(/);
  });
  it('l’ajout rapide publie « carte créée » une fois, après la création et le rangement', () => {
    const q = read('KanbanQuickAdd.tsx');
    expect(count(q, /publishCardCreated\(/g)).toBe(1);
    expect(q.indexOf("call('items.create'")).toBeLessThan(q.indexOf('publishCardCreated('));
  });
  it('la pose d’une étiquette (fiche et fenêtre des étiquettes) publie « étiquette posée », jamais le retrait', () => {
    const l = read('KanbanLabelsDialog.tsx');
    expect(count(l, /publishLabelPosed\(/g)).toBe(2);
    expect(l).toMatch(/if \(next && on\) publishLabelPosed/);
  });
  it('la case « Terminé » (T11) publie « terminé » : déjà câblée, non modifiée', () => {
    expect(read('use-done-state.ts')).toContain("publishCardEvent({ kind: 'card.done', origin: 'person'");
  });
});

describe('T12a : chemins qui ne réveillent AUCUNE règle', () => {
  const NEVER = ['use-selection-state.ts', 'card-copy-run.ts', 'board-copy-run.ts', 'use-paste-cards.ts', 'use-card-copy.ts', 'use-board-copy.ts', 'use-archive-state.ts', 'automation-run.ts', 'automation-open.ts', 'automation-due.ts', 'automation-undo.ts', 'use-automations.ts', 'use-due-repeat.ts', 'use-open-repeats.ts', 'rules-run.ts', 'use-rules-engine.ts', 'case-convert-run.ts'];
  it.each(NEVER)('%s ne publie aucun événement de règle', (f) => {
    let src = '';
    try {
      src = read(f);
    } catch {
      return; // fichier absent de cette tête : rien à publier
    }
    expect(src).not.toMatch(/publishCardEvent\(|publishCardCreated\(|publishCardMoved\(|publishLabelPosed\(/);
  });
  it('seuls six fichiers publient : les déplacements de carte, le changement de groupe (étiquette posée en changeant de ligne, D-550), l’ajout rapide, les étiquettes, la case « Terminé » et le dépôt qui change le statut (l3-6)', () => {
    const publishers = readdirSync(DIR)
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => /publishCardEvent\(|publishCardCreated\(|publishCardMoved\(|publishLabelPosed\(/.test(read(f)))
      .filter((f) => f !== 'rules-events.ts' && f !== 'automation-events.ts')
      .sort();
    expect(publishers).toEqual(['KanbanLabelsDialog.tsx', 'KanbanQuickAdd.tsx', 'kanban-card-moves.ts', 'kanban-grid.ts', 'use-done-state.ts', 'use-status-follow.ts']);
  });
  it('ce qu’un poste reçoit d’un autre ne publie rien : le concentrateur ne vit que dans l’écran qui a vu le geste (aucun abonnement au flux de réception)', () => {
    const engine = read('use-rules-engine.ts');
    expect(engine).not.toMatch(/sync\.|notices|onChange/);
  });
});
