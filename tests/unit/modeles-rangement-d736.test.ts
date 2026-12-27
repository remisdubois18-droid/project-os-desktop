/** D-736, calcul pur : ranger, ordonner et espacer les éléments d'un modèle ; ce que garde un modèle de page avec ses images. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { addItem, addLink, canMove, emptyProjectTemplate, encodeProjectTemplate, inOrder, moveItem, possibleParents, projectTemplateOutline, setLag, setParent, setSpan, shownSpans, type ProjectTemplateContent } from '../../src/core/project-templates';

const def = phasesMethod as MethodDefinition;
const action = def.objectTypes.find((t) => t.key === 'action')!;
/** Éléments e1, e2…, d'un jour, tous au premier niveau. */
const made = (...titles: string[]) => titles.reduce((c, t) => addItem(c, action, t, null).content, emptyProjectTemplate(def));
const titles = (c: ProjectTemplateContent) => inOrder(c).map((i) => i.title);
const parents = (c: ProjectTemplateContent, key: string) => possibleParents(c, key).map((i) => i.key);

describe('ranger', () => {
  it('un élément suit celui où il est rangé ; ni lui-même ni son contenu ne sont proposés', () => {
    let c = made('A', 'B', 'C');
    c = setParent(c, def, 'e3', 'e1');
    expect(titles(c)).toEqual(['A', 'C', 'B']);
    expect(parents(c, 'e1')).toEqual(['e2']);
    expect(setParent(c, def, 'e1', 'e3')).toBe(c);
    expect(titles(setParent(c, def, 'e3', null))).toEqual(['A', 'B', 'C']);
  });
  it('un élément ne se range ni dans ce qu’il attend, ni dans ce qui l’attend', () => {
    const c = addLink(made('A', 'B', 'C'), def, 'e2', 'e1');
    expect(parents(c, 'e2')).toEqual(['e3']);
    expect(parents(c, 'e1')).toEqual(['e3']);
    // C attend B : ranger A dans C ferait attendre A après B, qui attend A.
    expect(parents(addLink(c, def, 'e3', 'e2'), 'e1')).toEqual([]);
    for (const [k, p] of [['e2', 'e3'], ['e1', 'e3']] as const) expect(() => encodeProjectTemplate(setParent(c, def, k, p))).not.toThrow();
  });
  it('rangé dans un élément qui attend, il est repoussé avec lui', () => {
    let c = setSpan(made('A', 'B', 'C'), def, 'e1', { start: 0, end: 4 });
    c = setParent(addLink(c, def, 'e2', 'e1'), def, 'e3', 'e2');
    expect(shownSpans(c, def).get('e3')!.start).toBe(5);
  });
});

describe('ordonner', () => {
  it('un élément monte et descend parmi ceux du même rangement, avec son contenu', () => {
    let c = setParent(made('A', 'B', 'A1', 'A2'), def, 'e3', 'e1');
    c = setParent(c, def, 'e4', 'e1');
    c = moveItem(c, 'e4', -1);
    expect(titles(c)).toEqual(['A', 'A2', 'A1', 'B']);
    c = moveItem(c, 'e1', 1);
    expect(titles(c)).toEqual(['B', 'A', 'A2', 'A1']);
    expect([canMove(c, 'e2', -1), canMove(c, 'e1', 1), canMove(c, 'e4', 1)]).toEqual([false, false, true]);
    expect(moveItem(c, 'e2', -1)).toBe(c);
  });
});

describe('délai', () => {
  it('repousse l’élément, se lit dans le contenu, et zéro n’est pas gardé', () => {
    const c = addLink(made('A', 'B'), def, 'e2', 'e1');
    const later = setLag(c, def, 'e2', 'e1', 3);
    expect(shownSpans(later, def).get('e2')!.start).toBe(4);
    expect(projectTemplateOutline(later)).toContain('après A (délai de 3 j)');
    expect(setLag(later, def, 'e2', 'e1', 0).links).toEqual([{ from: 'e2', to: 'e1' }]);
    expect(setLag(c, def, 'e2', 'e1', 9999).links[0]!.lag).toBe(365);
  });
});
