/**
 * BAO-2 (D-259), étape 3 — vue en arbre (UC-16) : modèle pur (filtre qui garde les ancêtres « hors filtre », tri entre
 * frères seulement, repliage, motifs) et rendu (motif `treegrid` : `aria-level`, `aria-expanded`, `aria-setsize`,
 * `aria-posinset`, une seule ligne active ; numéro hiérarchique ; cumuls ; colonne de charge absente sans configuration).
 * Rendu statique (`renderToStaticMarkup`) ; le clavier réel est prouvé par l'e2e `bao2-arbre.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { DEFAULT_VIEW_TABLE_OPTIONS } from '../../src/core/domain/view-table';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { lostParents, wbsModel } from '../../src/renderer/features/projects/wbs/wbs-model';
import { rollupTexts, WbsTreeTable } from '../../src/renderer/features/projects/wbs/WbsTreeView';
import { ListTreeChoice } from '../../src/renderer/features/projects/wbs/ListTreeSwitch';

const withLoad: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao2', version: '1.0.0' });
const noLoad: MethodDefinition = { ...simpleMethod, key: 'test.bao2-sans', version: '1.0.0' };
const view: ViewDef = { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state'] } as ViewDef;

let n = 0;
const item = (id: string, title: string, parentId: string | null, state = 'a_faire', fields: FieldValues = {}, typeKey = 'action'): Item =>
  ({
    id,
    projectId: 'p',
    typeKey,
    ref: `${typeKey === 'action' ? 'A' : 'D'}-${++n}`,
    title,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: null,
    ...(parentId ? { parentId } : {}),
  }) as Item;

n = 0;
const lot = item('lot', 'Lot 1', null, 'a_faire', { charge: 9, debut: '2026-03-01', echeance: '2026-03-31' });
const t1 = item('t1', 'Tâche 1.1', 'lot', 'terminee', { charge: 2, debut: '2026-03-02', echeance: '2026-03-04' });
const t2 = item('t2', 'Rédiger', 'lot', 'a_faire', { charge: 3, debut: '2026-03-05', echeance: '2026-03-10' });
const t21 = item('t21', 'Relire', 't2', 'a_faire', {});
const seul = item('seul', 'Seule', null);
const dec = item('dec', 'Décision', null, 'a_instruire', {}, 'decision');
const sousDec = item('sd', 'Sous une décision', 'dec');
const items = [lot, t1, t2, t21, seul, dec, sousDec];
const all = new Set(items.map((i) => i.id));
const base = { def: withLoad, view, items, options: DEFAULT_VIEW_TABLE_OPTIONS, cells: null, kept: all, collapsed: new Set<string>(), sort: null };
const compact = (m: ReturnType<typeof wbsModel>) =>
  m.rows.map((r) => `${r.number} ${r.item.ref} n${r.level} ${r.posInSet}/${r.setSize}${r.hasChildren ? (r.expanded ? ' ouvert' : ' replié') : ''}${r.outOfFilter ? ' hors-filtre' : ''}${r.detached ? ` ${r.detached}` : ''}`);

describe('BAO-2 — modèle de l’arbre', () => {
  it('mêmes éléments que la vue ; parent d’un autre type : racine, « parent hors de cette vue »', () => {
    expect(compact(wbsModel(base))).toEqual(['1 A-1 n1 1/3 ouvert', '1.1 A-2 n2 1/2', '1.2 A-3 n2 2/2 ouvert', '1.2.1 A-4 n3 1/1', '2 A-5 n1 2/3', '3 A-7 n1 3/3 parent_outside']);
  });

  it('parent absent des éléments lus : « supprimé » s’il est connu supprimé, sinon « introuvable »', () => {
    const orphan = { ...seul, id: 'orphelin', ref: 'A-9', parentId: 'parti' };
    const all9 = { ...base, items: [seul, orphan], kept: new Set(['seul', 'orphelin']) };
    expect(lostParents(all9.items)).toEqual(['parti']);
    expect(wbsModel(all9).rows.map((r) => r.detached)).toEqual([undefined, 'parent_missing']);
    expect(wbsModel({ ...all9, deletedIds: new Set(['parti']) }).rows.map((r) => r.detached)).toEqual([undefined, 'parent_deleted']);
  });

  it('filtre : un élément retenu garde ses ancêtres, marqués « hors filtre » ; le numéro reste celui de l’arbre complet', () => {
    const m = wbsModel({ ...base, kept: new Set(['t21']) });
    expect(compact(m)).toEqual(['1 A-1 n1 1/1 ouvert hors-filtre', '1.2 A-3 n2 1/1 ouvert hors-filtre', '1.2.1 A-4 n3 1/1']);
  });

  it('replié : les descendants sont cachés ; tri d’une colonne : les frères entre eux seulement', () => {
    expect(compact(wbsModel({ ...base, collapsed: new Set(['lot']) }))).toEqual(['1 A-1 n1 1/3 replié', '2 A-5 n1 2/3', '3 A-7 n1 3/3 parent_outside']);
    const byTitle = wbsModel({ ...base, sort: { key: 'title', dir: 1 } });
    // Racines : Lot 1, Seule, Sous une décision ; sous Lot 1 : Rédiger avant Tâche 1.1 ; jamais un enfant hors de son parent.
    expect(byTitle.rows.map((r) => r.item.title)).toEqual(['Lot 1', 'Rédiger', 'Relire', 'Tâche 1.1', 'Seule', 'Sous une décision']);
  });

  it('cumuls : textes du parent (charge, écart de la valeur propre, dates, avancement pondéré)', () => {
    const m = wbsModel(base);
    expect(rollupTexts(m.rollups.byId.get('lot'), m.rollups.loadUnit)).toEqual({
      load: '5 j',
      loadFlag: 'propre : 9 j',
      dates: '02/03/2026 → 10/03/2026',
      datesFlag: '',
      progress: '1/2 (50\u00a0%) ; pondéré : 100\u00a0%',
    });
    expect(rollupTexts(m.rollups.byId.get('t1'), 'j')).toEqual({ load: '', loadFlag: '', dates: '', datesFlag: '', progress: '' });
  });
});

describe('BAO-2 — rendu de l’arbre', () => {
  const html = (def: MethodDefinition, canMove: boolean) => {
    const m = wbsModel({ ...base, def });
    return renderToStaticMarkup(
      createElement(WbsTreeTable, {
        def,
        view,
        rows: m.rows,
        rollups: m.rollups,
        cells: null,
        activeId: null,
        sort: null,
        canMove,
        onSort: () => undefined,
        onToggle: () => undefined,
        onOpen: () => undefined,
        onFocusRow: () => undefined,
        onKey: () => undefined,
      }),
    );
  };

  it('treegrid : niveau, position, taille, déplié ; une seule ligne active ; numéro ; colonnes de la liste puis cumuls', () => {
    const h = html(withLoad, true);
    expect(h).toContain('role="treegrid"');
    expect(h).toContain('aria-label="Découpage du projet"');
    expect(h).toMatch(/<tr role="row" tabindex="0" aria-level="1" aria-posinset="1" aria-setsize="3" aria-expanded="true" data-item-ref="A-1" data-wbs-number="1"/);
    expect(h).toMatch(/<tr role="row" tabindex="-1" aria-level="3" aria-posinset="1" aria-setsize="1" data-item-ref="A-4" data-wbs-number="1.2.1"/);
    expect(h.match(/tabindex="0"/g)).toHaveLength(1);
    expect(h).toContain('<th scope="col">N°</th>');
    expect(h).toContain('Charge cumulée (j)');
    expect(h).toContain('Dates cumulées');
    expect(h).toContain('Avancement');
    expect(h).toContain('parent hors de cette vue');
    expect(h).toContain('Alt + Maj + → : abaisser');
  });

  it('sans droit de déplacer : l’aide ne cite pas les gestes ; sans charge configurée : pas de colonne de charge', () => {
    const h = html(noLoad, false);
    expect(h).not.toContain('Alt + Maj');
    expect(h).not.toContain('Charge cumulée');
    expect(h).toContain('Dates cumulées');
  });

  it('bascule « Liste | Arbre » : groupe radio nommé, la liste cochée par défaut', () => {
    const h = renderToStaticMarkup(createElement(ListTreeChoice, { name: 'actions', mode: 'list', onChoose: () => undefined }));
    expect(h).toContain('role="radiogroup" aria-label="Affichage de la liste"');
    expect(h).toMatch(/is-checked"><input type="radio" name="list-mode-actions" checked=""\/><span>Liste<\/span>/);
    expect(h).toContain('<span>Arbre</span>');
  });
});
