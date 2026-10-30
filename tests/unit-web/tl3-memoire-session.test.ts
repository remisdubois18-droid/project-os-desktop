/**
 * TL3, étape 2a (UC-16 ; D-84) — le filtre est gardé dans la mémoire de session de l'écran (`projectNavAdapter.ts`), par projet et
 * par compte : rendu au retour, oublié en ouvrant un autre projet ou sous un autre compte (dès le premier rendu), jamais d'un autre
 * projet, toujours renormalisé à la lecture. Rien n'est écrit sur le disque. Aucun `.tsx`.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_FILTER, FILTER_MAX_TEXT, FILTER_MAX_WORDS, type KanbanFilter } from '../../src/renderer/features/projects/views/kanban-filter';
import { clearNavSessionsForTests, navScopeChanged, rememberFilter, rememberedFilter } from '../../src/renderer/features/projects/projectNavAdapter';

const f = (o: Partial<KanbanFilter>): KanbanFilter => ({ ...EMPTY_FILTER, ...o });

const SOURCES = import.meta.glob('../../src/renderer/features/projects/projectNavAdapter.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

beforeEach(() => clearNavSessionsForTests());

describe('mémoire du filtre (session, par projet et par compte)', () => {
  it('sans rien de mémorisé : filtre vide', () => {
    expect(rememberedFilter('p1', 'local')).toEqual(EMPTY_FILTER);
  });
  it('le filtre mémorisé est rendu au retour dans le même projet et sous le même compte', () => {
    rememberFilter('p1', 'local', f({ text: 'rapport budget', mine: true, due: ['today'] }));
    const back = rememberedFilter('p1', 'local');
    expect(back.text).toBe('rapport budget');
    expect(back.mine).toBe(true);
    expect(back.due).toEqual(['today']);
  });
  it('un autre projet efface le filtre : le retour dans le premier le trouve vide', () => {
    rememberFilter('p1', 'local', f({ text: 'x' }));
    expect(rememberedFilter('p2', 'local')).toEqual(EMPTY_FILTER);
    expect(rememberedFilter('p1', 'local')).toEqual(EMPTY_FILTER);
  });
  it('aucun identifiant d’un autre projet ne traverse : une étiquette de A n’est jamais lue dans B', () => {
    rememberFilter('A', 'local', f({ labelIds: ['etiquette-de-A'], noLabel: true }));
    const inB = rememberedFilter('B', 'local');
    expect(inB.labelIds).toEqual([]);
    expect(inB.noLabel).toBe(false);
  });
  it('un autre compte : filtre vide dès la première lecture, sans attendre navScopeChanged', () => {
    rememberFilter('p1', 'account:a', f({ text: 'confidentiel' }));
    expect(rememberedFilter('p1', 'account:b')).toEqual(EMPTY_FILTER);
    // et le texte de l'ancien compte n'est pas rendu non plus si l'ancien compte revient
    expect(rememberedFilter('p1', 'account:a')).toEqual(EMPTY_FILTER);
  });
  it('navScopeChanged (changement de compte observé) efface le filtre', () => {
    navScopeChanged('account:a');
    rememberFilter('p1', 'account:a', f({ text: 'x' }));
    expect(navScopeChanged('account:b')).toBe(true);
    expect(rememberedFilter('p1', 'account:a')).toEqual(EMPTY_FILTER);
  });
  it('le compte n’est pas encore lu (clé nulle) : filtre vide et rien n’est mémorisé', () => {
    rememberFilter('p1', 'local', f({ text: 'x' }));
    expect(rememberedFilter('p1', null)).toEqual(EMPTY_FILTER);
    rememberFilter('p1', null, f({ text: 'y' }));
    expect(rememberedFilter('p1', 'local').text).toBe('x');
  });
  it('la lecture renormalise : champ inconnu ignoré, texte coupé à 200 caractères, 20 mots au plus', () => {
    const forged = { ...f({ text: 'a'.repeat(10_000) }), inconnu: 'x', labelIds: [1, 'ok', { a: 1 }] } as unknown as KanbanFilter;
    rememberFilter('p1', 'local', forged);
    const back = rememberedFilter('p1', 'local') as unknown as Record<string, unknown>;
    expect((back.text as string).length).toBeLessThanOrEqual(FILTER_MAX_TEXT);
    expect(back.inconnu).toBeUndefined();
    expect(back.labelIds).toEqual(['ok']);
    rememberFilter('p1', 'local', f({ text: Array.from({ length: 500 }, () => 'a').join(' ') }));
    expect(rememberedFilter('p1', 'local').text.split(/\s+/).length).toBeLessThanOrEqual(FILTER_MAX_WORDS);
  });
  it('la valeur rendue est une copie : la modifier ne change pas la mémoire', () => {
    rememberFilter('p1', 'local', f({ labelIds: ['l1'] }));
    (rememberedFilter('p1', 'local').labelIds as string[]).push('l2');
    expect(rememberedFilter('p1', 'local').labelIds).toEqual(['l1']);
  });
});

describe('rien sur le disque', () => {
  it('l’adaptateur n’écrit pas le filtre : ni localStorage, ni sessionStorage, ni appel de l’interface', () => {
    const src = Object.values(SOURCES)[0]!.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/localStorage|sessionStorage|indexedDB|\bcall\(/);
  });
});
