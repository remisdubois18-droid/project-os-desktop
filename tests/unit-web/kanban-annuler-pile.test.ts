/** Suite des gestes annulables du Kanban (D-605) et phrases d'un refus, sans React : relevés kanban-3, 5, 6 et 11. */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import { refusal, refusalText } from '../../src/renderer/api/refusal';
import { groupBack, UNDO_GONE, UNDO_LOCKED } from '../../src/renderer/features/projects/views/kanban-undo-messages';
import { groupedWillKeep } from '../../src/renderer/features/projects/views/kanban-status-messages';
import { undoStack, type UndoStep } from '../../src/renderer/features/projects/views/undo-stack';
import { groupedMoveSplit } from '../../src/renderer/features/projects/views/use-status-follow';

function setup() {
  const log: string[] = [];
  const said: string[] = [];
  const voice = { active: true, say: (t: string) => void said.push(t), info: (t: string) => void log.push(`info ${t}`), error: (t: string, lines: string[] = []) => void log.push(['erreur', t, ...lines].join(' ')), onBack: (id: string) => void log.push(`focus ${id}`) };
  const stack = undoStack(() => voice);
  const step = (text: string, over: Partial<UndoStep> = {}): UndoStep => ({ viewKey: 'kanban', undo: async () => ({ done: true, text }), ...over });
  return { stack, step, log, said, voice };
}
const refused = (code: 'IMMUTABLE' | 'FORBIDDEN', message: string) => async () => Promise.reject(new ApiError(code, message));

describe('Ctrl + Z', () => {
  it('défait le dernier geste, quel qu’il soit, puis celui d’avant ; à la fin il le dit à l’écran', async () => {
    const { stack, step, log, said } = setup();
    stack.push(step('carte', { undo: async () => ({ done: true, text: 'carte', itemId: 'a' }) }));
    stack.push(step('groupe'));
    stack.push(step('tri'));
    for (let i = 0; i < 4; i++) await stack.last();
    expect(log).toEqual(['info tri', 'info groupe', 'info carte', 'focus a', `info ${UNDO_GONE}`]);
    expect(said).toEqual(['tri', 'groupe', 'carte', UNDO_GONE]);
  });

  it('un refus que la personne peut lever garde le geste ; un refus définitif l’oublie et laisse le tour au précédent', async () => {
    const { stack, step, log } = setup();
    stack.push(step('premier'));
    let archived = true;
    stack.push(step('second', { undo: async () => (archived ? refused('IMMUTABLE', 'Cette carte est archivée : restaurez-la d’abord.')() : { done: true, text: 'second' }) }));
    await stack.last();
    archived = false;
    await stack.last();
    expect(log).toEqual(['erreur Cette carte est archivée : restaurez-la d’abord.', 'info second']);
    stack.push(step('trop tard', { undo: refused('FORBIDDEN', 'Trop tard.') }));
    await stack.last();
    await stack.last();
    expect(log.slice(2)).toEqual(['erreur Trop tard.', 'info premier']);
  });

  it('annulation interrompue : ce n’est pas la carte qui a changé, le geste reste', async () => {
    const { stack, step, log } = setup();
    let cut = true;
    stack.push(step('carte', { undo: async () => (cut ? Promise.reject(new ApiError('CONFLICT', 'Interrompu.', { batch: 'gone' })) : { done: true, text: 'carte' }) }));
    await stack.last();
    cut = false;
    await stack.last();
    expect(log).toEqual(['erreur Interrompu.', 'info carte']);
  });

  it('tout a changé depuis : la phrase est une erreur et le geste est oublié', async () => {
    const { stack, step, log } = setup();
    stack.push(step('x', { undo: async () => ({ done: false, text: 'A-1 a changé depuis : rien n’est annulé.' }) }));
    await stack.last();
    await stack.last();
    expect(log).toEqual(['erreur A-1 a changé depuis : rien n’est annulé.', `info ${UNDO_GONE}`]);
  });

  it('le bouton d’une annonce défait son geste une seule fois ; un geste défait par sa barre sort de la suite', async () => {
    const { stack, step, log } = setup();
    const first = stack.push(step('un'));
    const second = step('deux');
    stack.push(second);
    await first();
    await first();
    stack.forget(second);
    await stack.last();
    expect(log).toEqual(['info un', `info ${UNDO_GONE}`, `info ${UNDO_GONE}`]);
  });

  it('dix gestes au plus, ceux du tableau montré ; rien pendant une écriture en cours ni en lecture seule', async () => {
    const { stack, step, log, voice } = setup();
    stack.push(step('autre tableau', { viewKey: 'autre' }));
    for (let i = 1; i <= 12; i++) stack.push(step(String(i)));
    await Promise.all([stack.last(), stack.last()]);
    expect(log).toEqual(['info 12']);
    const button = stack.push(step('13'));
    voice.active = false;
    await stack.last();
    expect(log).toHaveLength(1);
    await button();
    expect(log.splice(1)).toEqual([`info ${UNDO_LOCKED}`]);
    voice.active = true;
    for (let i = 0; i < 10; i++) await stack.last();
    expect(log.slice(1)).toEqual([13, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((n) => `info ${n}`));
  });
});

describe('phrase d’un refus', () => {
  const vague = 'Certaines valeurs sont invalides.';
  it('un seul problème nommé remplace la phrase vague ; plusieurs la suivent, sans doublon', () => {
    expect(refusal({ message: vague, issues: [{ message: 'L’échéance ne peut pas précéder la date de début.' }] })).toEqual({ title: 'L’échéance ne peut pas précéder la date de début.', lines: [] });
    expect(refusal({ message: vague, issues: [{ message: 'A.' }, { message: 'B.' }], reasons: ['A.'] })).toEqual({ title: vague, lines: ['A.', 'B.'] });
    expect(refusal({ message: 'Refusé.', reasons: ['Refusé.', 'Champ vide.'] })).toEqual({ title: 'Refusé.', lines: ['Champ vide.'] });
    expect(refusalText({ message: 'Refusé.', reasons: ['Champ vide.'] })).toBe('Refusé. Champ vide.');
    expect(refusal({ message: vague })).toEqual({ title: vague, lines: [] });
  });
});

describe('déplacement de plusieurs cartes', () => {
  const layout = { follows: true, statusColumns: [{ columnId: 'c1', stateKey: 'a_faire' }, { columnId: 'c3', stateKey: 'terminee' }], archivedStatusColumns: [], visibleIds: new Set(['c1', 'c3']), knownIds: new Set(['c1', 'c3']) };
  it('compte à part les cartes qui restent dans la colonne de leur statut', () => {
    const cards = [{ state: 'a_faire' }, { state: 'terminee' }, { state: null }];
    expect(groupedMoveSplit(cards, 'c3', layout)).toEqual({ moved: 2, kept: 1 });
    expect(groupedMoveSplit(cards, 'c3', { ...layout, follows: false })).toEqual({ moved: 3, kept: 0 });
    expect(groupedMoveSplit(cards, 'c3', null)).toEqual({ moved: 3, kept: 0 });
  });
  it('le dit avant d’écrire, au singulier comme au pluriel, et dit ce qui est revenu', () => {
    expect(groupedWillKeep(2, 'Terminée')).toBe('2 cartes ont un autre statut que « Terminée » : elles seront dans la colonne de leur statut. Pour changer un statut, glissez la carte.');
    expect(groupedWillKeep(1, 'Terminée')).toContain('1 carte a un autre statut que « Terminée » : elle sera dans');
    expect(groupBack({ back: 2, changed: 0 })).toBe('2 cartes sont revenues à leur place.');
    expect(groupBack({ back: 1, changed: 1 })).toBe('1 carte est revenue à sa place. 1 carte a changé depuis et reste où elle est.');
    expect(groupBack({ back: 0, changed: 3 })).toBe('Les cartes ont changé depuis : rien n’est annulé.');
  });
});
