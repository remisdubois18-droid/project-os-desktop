/**
 * BAO-15, étape 1 — onglet « Changements » et emplacement du Studio, rendus réels (client et lectures simulés, comme
 * `aud-2-references.test.ts`) : bloc absent (phrase « impacts non réglés », demandes listées), cumul des approuvées et
 * des demandes en attente, impacts négatifs et non chiffrés nommés, gestes de lien sur un projet modifiable, colonne
 * absente quand la lecture des liens a échoué.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';

let links: unknown = [];
let linksError: unknown = null;
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('loadAffectsLinks')) return linksError ? { ...q(undefined), error: linksError } : q(links);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ChangesTab, UNSET_NOTE } = await import('../../src/renderer/features/changes/ChangesTab');
const { ChangesStudioInsert, changesBlockOf } = await import('../../src/renderer/features/changes/StudioInsert');

const BLOCK = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };
// D-386 (FUN-N19) : la Méthode par phases 1.9.0 porte le bloc ; la base d'essai le retire pour partir d'un « bloc absent ».
const { changes: _changes, ...modulesWithoutChanges } = phasesMethod.modules ?? {};
const phasesSansBloc: MethodDefinition = { ...phasesMethod, modules: modulesWithoutChanges };
const withBlock = (block?: unknown): MethodDefinition => (block ? { ...phasesMethod, modules: { changes: block } } : phasesSansBloc);
const it_ = (id: string, typeKey: string, state: string, fields: Record<string, unknown> = {}) => ({ id, ref: id.toUpperCase(), title: `T ${id}`, typeKey, state, fields }) as unknown as Item;
const ITEMS = [
  it_('c1', 'changement', 'approuvee', { impact_delai: 5, impact_cout: 1000 }),
  it_('c2', 'changement', 'approuvee', { impact_delai: -2 }),
  it_('c3', 'changement', 'demandee', { impact_delai: 3, impact_cout: 200 }),
  it_('c4', 'changement', 'rejetee', { impact_delai: 40 }),
  it_('a1', 'action', 'a_faire'),
];
const ctx = (def: MethodDefinition, status = 'active') =>
  ({
    project: { id: 'p1', name: 'P', status, rev: 1, fields: {}, methodKey: def.key, methodVersion: def.version },
    method: { definition: def },
    items: ITEMS,
    openItem: () => undefined,
  }) as never;
const render = (def: MethodDefinition, status?: string) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(ChangesTab, { ctx: ctx(def, status) })));

describe('onglet Changements', () => {
  it('bloc absent : phrase « impacts non réglés », demandes listées, aucun cumul', () => {
    links = [];
    const html = render(withBlock());
    expect(UNSET_NOTE).toContain('Impacts non réglés pour cette méthode');
    expect(html).toContain('Impacts non réglés pour cette méthode');
    expect(html).toContain('data-changes="non-regle"');
    for (const r of ['C1', 'C2', 'C3', 'C4']) expect(html).toContain(`data-change-ref="${r}"`);
    expect(html).not.toContain('data-changes="cumul"');
    expect(html).toContain('non réglé');
  });

  it('cumul : approuvées +5 jours de travail et 1 000, négatif à part, en attente séparées, refusée non comptée', () => {
    const html = render(withBlock(BLOCK));
    const total = (key: string) => new RegExp(`data-total="${key}"[^]*?data-value="?[^>]*>([^<]*)<`).exec(html)?.[1];
    expect(total('approuve-delai')).toBe('+5 jours de travail');
    expect(total('attente-delai')).toBe('+3 jours de travail');
    expect(html).toMatch(/data-total="approuve-delai"[^]*?data-negatives[^>]*>[^<]*1 impact négatif \(−2 jours de travail, jamais reporté\) : C2/);
    expect(html).toMatch(/data-total="approuve-cout"[^]*?non chiffré : C2/);
    expect(html).toContain('data-status="excluded"');
    expect(html).toContain('Les impacts sur le délai sont comptés en jours de travail.');
  });

  it('statut : le classement est dit après le nom, sauf s’il le répète', () => {
    const cell = (ref: string) => new RegExp(`data-change-ref="${ref}"[^]*?</td><td>([^]*?)</td>`).exec(render(withBlock(BLOCK)))![1]!.split(/<[^>]+>/).join('').trim();
    expect(['C1', 'C3', 'C4'].map(cell)).toEqual(['Approuvée', 'Demandée (en attente)', 'Rejetée (non comptée)']);
  });

  it('gestes de lien : présents sur un projet modifiable, absents sinon', () => {
    links = [{ id: 'l1', projectId: 'p1', fromId: 'c1', toId: 'a1', kind: 'changes.affects', createdAt: '', createdBy: '' }];
    const yes = render(withBlock(BLOCK));
    expect(yes).toContain('aria-label="Délier A1 de C1"');
    expect(yes).toContain('aria-label="Lier à C2"');
    expect(yes).toMatch(/data-affected="A1"/);
    const no = render(withBlock(BLOCK), 'archived');
    expect(no).not.toContain('Délier');
    expect(no).not.toContain('aria-label="Lier');
    expect(no).toMatch(/data-affected="A1"/);
  });

  it('lecture des liens en échec : dite par le bandeau et par le report, pas de colonne « Éléments concernés »', () => {
    linksError = { message: 'Fichier verrouillé.' };
    const html = render(withBlock(BLOCK));
    expect(html).not.toMatch(/<th scope="col"[^>]*>(<button[^>]*>)?Éléments concernés/);
    expect(html).toContain('Fichier verrouillé.');
    expect(html).toContain('Les éléments concernés ou les traces des reports n’ont pas pu être lus : le report n’est pas offert.');
    linksError = null;
  });
});

describe('emplacement du Studio', () => {
  it('bloc proposé : seulement les types ayant un champ choisi ; aucun champ → aucun bloc', () => {
    expect(changesBlockOf([{ typeKey: 'changement' }])).toBeNull();
    expect(changesBlockOf([{ typeKey: 'changement', delayField: 'impact_delai' }, { typeKey: 'autre' }])).toEqual({ types: [{ typeKey: 'changement', delayField: 'impact_delai' }] });
  });

  it('rendu : rien sans type de trait change ; bouton d’ouverture sinon', () => {
    const noChange: MethodDefinition = { ...phasesMethod, objectTypes: phasesMethod.objectTypes.filter((t) => !t.traits.includes('change')) };
    expect(renderToStaticMarkup(createElement(ChangesStudioInsert, { draft: noChange, apply: () => undefined }))).toBe('');
    const html = renderToStaticMarkup(createElement(ChangesStudioInsert, { draft: phasesSansBloc, apply: () => undefined }));
    expect(html).toContain('Impacts des demandes de changement…');
    expect(html).toContain('non réglés');
  });
});
