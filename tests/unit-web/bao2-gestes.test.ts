/**
 * BAO-2 (D-259), étape 3 — gestes de l'arbre (UC-16) : touches (motif `treegrid`, Alt + Maj + flèches pour abaisser et
 * remonter, rien sans le droit), cible d'un geste par la règle unique (`judgeParentMove`), annulation (relire, comparer,
 * réécrire), section « Découpage » de la fiche (choix du parent sans descendant, droits sans trace, phrase de suppression).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { WBS_MAX_DEPTH } from '../../src/core/domain/wbs-tree';
import { simpleMethod } from '../../src/core/methods/builtin';
import { wbsKeyAction, type WbsKey } from '../../src/renderer/features/projects/wbs/wbs-keys';
import { moveTarget, type WbsRow } from '../../src/renderer/features/projects/wbs/wbs-model';
import { undoParentMove } from '../../src/renderer/features/projects/wbs/wbs-undo';
import { childrenWarning, deletedReloadKey, parentChoices, WbsSectionView } from '../../src/renderer/features/projects/wbs/WbsSection';

const k = (key: string, mods: Partial<WbsKey> = {}): WbsKey => ({ key, altKey: false, shiftKey: false, ctrlKey: false, metaKey: false, ...mods });
const leaf = { hasChildren: false, expanded: false, level: 2 };
const open = { hasChildren: true, expanded: true, level: 1 };
const closed = { hasChildren: true, expanded: false, level: 1 };

describe('BAO-2 — touches', () => {
  it('↑ ↓ Début Fin Entrée ; → déplie puis descend ; ← replie puis remonte au parent', () => {
    expect(['ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter'].map((x) => wbsKeyAction(k(x), leaf, true))).toEqual(['up', 'down', 'first', 'last', 'open']);
    expect(wbsKeyAction(k('ArrowRight'), closed, true)).toBe('expand');
    expect(wbsKeyAction(k('ArrowRight'), open, true)).toBe('toChild');
    expect(wbsKeyAction(k('ArrowRight'), leaf, true)).toBeNull();
    expect(wbsKeyAction(k('ArrowLeft'), open, true)).toBe('collapse');
    expect(wbsKeyAction(k('ArrowLeft'), leaf, true)).toBe('toParent');
    expect(wbsKeyAction(k('ArrowLeft'), { ...closed, level: 1 }, true)).toBeNull();
  });

  it('Alt + Maj + → abaisser, Alt + Maj + ← remonter ; sans le droit : rien ; Alt seul, Ctrl : rien', () => {
    expect(wbsKeyAction(k('ArrowRight', { altKey: true, shiftKey: true }), leaf, true)).toBe('indent');
    expect(wbsKeyAction(k('ArrowLeft', { altKey: true, shiftKey: true }), leaf, true)).toBe('outdent');
    expect(wbsKeyAction(k('ArrowRight', { altKey: true, shiftKey: true }), leaf, false)).toBeNull();
    expect(wbsKeyAction(k('ArrowRight', { altKey: true }), leaf, true)).toBeNull();
    expect(wbsKeyAction(k('ArrowDown', { ctrlKey: true }), leaf, true)).toBeNull();
    expect(wbsKeyAction(k('ArrowUp', { shiftKey: true }), leaf, true)).toBeNull();
  });
});

const it_ = (id: string, ref: string, parentId?: string): Item => ({ id, ref, typeKey: 'action', title: id, state: 'a_faire', fields: {}, ...(parentId ? { parentId } : {}), deletedAt: null }) as Item;
const row = (item: Item, level: number, parentId: string | null): WbsRow => ({ item, number: '', level, posInSet: 1, setSize: 1, hasChildren: false, expanded: false, outOfFilter: false, parentId });

describe('BAO-2 — cible d’un geste', () => {
  const a = it_('a', 'A-1');
  const b = it_('b', 'A-2');
  const b1 = it_('b1', 'A-3', 'b');
  const c = it_('c', 'A-4');
  const items = [a, b, b1, c];
  const rows = [row(a, 1, null), row(b, 1, null), row(b1, 2, 'b'), row(c, 1, null)];

  it('abaisser : sous le frère affiché au-dessus (en sautant ses descendants) ; première ligne : refus dit', () => {
    expect(moveTarget('indent', rows, 3, items)).toEqual({ ok: true, parentId: 'b', parentRef: 'A-2' });
    expect(moveTarget('indent', rows, 1, items)).toEqual({ ok: true, parentId: 'a', parentRef: 'A-1' });
    expect(moveTarget('indent', rows, 0, items)).toEqual({ ok: false, message: 'Aucune ligne de même niveau au-dessus : impossible d’abaisser.' });
    expect(moveTarget('indent', rows, 2, items)).toMatchObject({ ok: false });
  });

  it('remonter : frère de son parent ; racine : refus dit', () => {
    expect(moveTarget('outdent', rows, 2, items)).toEqual({ ok: true, parentId: null, parentRef: null });
    expect(moveTarget('outdent', rows, 0, items)).toEqual({ ok: false, message: 'Déjà à la racine : impossible de remonter.' });
  });

  it('profondeur : abaisser sous un 10ᵉ niveau est refusé par la règle unique', () => {
    const chain: Item[] = [];
    for (let i = 0; i < WBS_MAX_DEPTH; i++) chain.push(it_(`n${i}`, `A-${10 + i}`, i ? `n${i - 1}` : undefined));
    const extra = it_('x', 'A-99', `n${WBS_MAX_DEPTH - 2}`);
    const rws = [...chain.map((x, i) => row(x, i + 1, i ? `n${i - 1}` : null)), row(extra, WBS_MAX_DEPTH, `n${WBS_MAX_DEPTH - 2}`)];
    expect(moveTarget('indent', rws, rws.length - 1, [...chain, extra])).toEqual({ ok: false, message: 'Trop de niveaux : 10 au plus.' });
  });
});

describe('BAO-2 — annulation', () => {
  const move = { itemId: 'x', ref: 'A-3', before: 'p1', after: 'p2' };
  it('relit, compare, réécrit l’ancien parent', async () => {
    const calls: unknown[] = [];
    const out = await undoParentMove(move, { get: async () => ({ id: 'x', parentId: 'p2', deletedAt: null }), setParent: async (id, p) => void calls.push([id, p]) });
    expect(out).toEqual({ ok: true, text: 'Annulé : A-3 est revenu à sa place.' });
    expect(calls).toEqual([['x', 'p1']]);
  });
  it('changé depuis, supprimé, refusé : rien d’écrit, la raison est dite', async () => {
    const never = async () => {
      throw new Error('ne doit pas être appelé');
    };
    expect(await undoParentMove(move, { get: async () => ({ id: 'x', parentId: 'p3', deletedAt: null }), setParent: never })).toEqual({
      ok: false,
      text: 'Impossible d’annuler pour A-3 : son parent a été changé depuis ; il reste où il est.',
    });
    expect((await undoParentMove(move, { get: async () => ({ id: 'x', parentId: 'p2', deletedAt: 'x' }), setParent: never })).text).toMatch(/supprimé/);
    const refused = await undoParentMove(move, {
      get: async () => ({ id: 'x', parentId: 'p2', deletedAt: null }),
      setParent: async () => {
        throw new Error('Boucle : A-1 est déjà un sous-élément de A-3.');
      },
    });
    expect(refused).toEqual({ ok: false, text: 'Impossible d’annuler pour A-3 : Boucle : A-1 est déjà un sous-élément de A-3.' });
  });
});

describe('BAO-2 — section « Découpage »', () => {
  const p = { ...it_('p', 'A-1'), title: 'Parent' } as Item;
  const e = { ...it_('e', 'A-2', 'p'), title: 'Enfant' } as Item;
  const pe = { ...it_('pe', 'A-3', 'e'), title: 'Petit' } as Item;
  const o = { ...it_('o', 'A-4'), title: 'Autre' } as Item;
  const items = [p, e, pe, o];
  const view = (writable: boolean, item = p) =>
    renderToStaticMarkup(
      createElement(WbsSectionView, { item, def: simpleMethod, items, writable, busy: false, live: null, onParent: () => undefined, onAdd: async () => true, onRefuse: () => undefined, onCheck: () => undefined, onOpen: () => undefined, onUndo: async () => undefined }),
    );

  it('choix du parent : ni lui-même, ni ses descendants', () => {
    expect(parentChoices(p, items).map((x) => x.ref)).toEqual(['A-4']);
    expect(parentChoices(pe, items).map((x) => x.ref)).toEqual(['A-1', 'A-2', 'A-4']);
  });

  it('relance 1 — ancêtres supprimés comptés comme le service : un parent au 10ᵉ niveau sous un ancêtre supprimé n’est pas proposé', () => {
    // Chaîne d0 → d1 (supprimés, hors de la liste des vivants) → n1 … n8 : n8 est au 10ᵉ niveau pour le service.
    const d0 = { ...it_('d0', 'A-100'), deletedAt: '2026-11-19T00:00:00Z' } as Item;
    const d1 = { ...it_('d1', 'A-99', 'd0'), deletedAt: '2026-11-19T00:00:00Z' } as Item;
    const chain: Item[] = [];
    for (let k = 1; k <= 8; k++) chain.push(it_(`n${k}`, `A-${100 + k}`, k === 1 ? 'd1' : `n${k - 1}`));
    const x = it_('x', 'A-200');
    const living = [...chain, x];
    // Sans les supprimés, n8 paraît au 9ᵉ niveau : il serait proposé à tort.
    expect(parentChoices(x, living, [d0, d1]).map((c) => c.ref)).not.toContain('A-108');
    expect(parentChoices(x, living, [d0, d1]).map((c) => c.ref)).toContain('A-107');
    // Un supprimé n'est jamais proposé comme parent.
    expect(parentChoices(x, living, [d0, d1]).map((c) => c.ref)).not.toContain('A-100');
  });

  it('projet modifiable : liste de choix, sous-éléments, bouton d’ajout ; lecture seule : texte seul, aucun geste', () => {
    const h = view(true);
    expect(h).toContain('<h3');
    expect(h).toContain('Découpage');
    expect(h).toContain('data-testid="wbs-parent"');
    expect(h).toContain('A-2 « Enfant »');
    expect(h).toContain('Ajouter un sous-élément');
    const r = view(false, e);
    expect(r).not.toContain('<select');
    expect(r).not.toContain('Ajouter un sous-élément');
    expect(r).toContain('Parent : A-1 « Parent »');
    expect(r).toContain('A-3 « Petit »');
  });

  it('relance 2 — le champ d’ajout n’a pas « titre » dans son nom accessible (la fiche garde un seul champ « Titre ») ; texte d’aide gardé', () => {
    const h = view(true);
    // Noms accessibles : textes des <label> et attributs aria-label (ce que lit getByLabel, sans tenir compte de la casse).
    const names = [...h.matchAll(/<label[^>]*>([^<]*)<\/label>/g), ...h.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]!.trim());
    expect(names.filter((n) => /titre/i.test(n))).toEqual([]);
    expect(h).toMatch(/<label for="wbs-add-p"[^>]*>Nouveau sous-élément<\/label>/);
    expect(h).toContain('placeholder="Titre du sous-élément"');
  });

  it('relance 2 — supprimés relus seulement quand la liste des éléments vivants change, pas à chaque modification', () => {
    const k = deletedReloadKey(items);
    expect(deletedReloadKey([{ ...p, title: 'Parent renommé', rev: 9 } as Item, e, pe, o])).toBe(k); // modification : même clé
    expect(deletedReloadKey([e, pe, o, p])).toBe(k); // ordre indifférent
    expect(deletedReloadKey([p, e, pe])).not.toBe(k); // suppression (o quitte la liste) : relecture
    expect(deletedReloadKey([p, e, pe, { ...o, deletedAt: '2026-11-19T00:00:00Z' } as Item])).toBe(deletedReloadKey([p, e, pe])); // supprimé resté dans la liste : compté comme parti
    expect(deletedReloadKey([...items, it_('n', 'A-9')])).not.toBe(k); // création ou restauration : relecture
  });

  it('suppression d’un parent : la confirmation dit combien de sous-éléments remontent', () => {
    expect(childrenWarning(items, 'p')).toBe('\n\n1 sous-élément remontera à la racine (il garde son parent, qui pourra être restauré).');
    expect(childrenWarning([...items, { ...it_('f', 'A-5', 'p') }], 'p')).toMatch(/2 sous-éléments remonteront/);
    expect(childrenWarning(items, 'o')).toBe('');
  });
});
