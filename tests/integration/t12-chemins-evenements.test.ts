/**
 * T12a — chemins d'événement (statique, sur les sources : les essais du projet node n'importent aucun .tsx). Réveillent les règles : le rangement
 * (glisser-déposer, Alt+flèches, menu : un seul point, `place`), l'ajout rapide, la pose d'étiquette (fiche et fenêtre des étiquettes) et la case
 * « Terminé » (T11). Ne réveillent aucune règle : les gestes groupés de T5, la copie (T5, T6c), le collage, la restauration d'une carte, le tri de T6b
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
    const view = read('KanbanView.tsx');
    expect(count(view, /publishCardMoved\(/g)).toBe(1);
    const place = view.slice(view.indexOf('const place = async'), view.indexOf('const failure ='));
    expect(place).toContain("await call('board.placeCard'");
    expect(place.indexOf("await call('board.placeCard'")).toBeLessThan(place.indexOf('publishCardMoved('));
    expect(place.indexOf('publishCardMoved(')).toBeLessThan(place.indexOf('return true'));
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
  it('seuls quatre fichiers publient : la vue, l’ajout rapide, les étiquettes, la case « Terminé »', () => {
    const publishers = readdirSync(DIR)
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => /publishCardEvent\(|publishCardCreated\(|publishCardMoved\(|publishLabelPosed\(/.test(read(f)))
      .filter((f) => f !== 'rules-events.ts' && f !== 'automation-events.ts')
      .sort();
    expect(publishers).toEqual(['KanbanLabelsDialog.tsx', 'KanbanQuickAdd.tsx', 'KanbanView.tsx', 'use-done-state.ts']);
  });
  it('ce qu’un poste reçoit d’un autre ne publie rien : le concentrateur ne vit que dans l’écran qui a vu le geste (aucun abonnement au flux de réception)', () => {
    const engine = read('use-rules-engine.ts');
    expect(engine).not.toMatch(/sync\.|notices|onChange/);
  });
});
