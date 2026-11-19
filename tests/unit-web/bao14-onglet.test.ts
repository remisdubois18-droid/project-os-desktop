/**
 * BAO-14 étape 2 — onglet « Recette » : sans droit `items.create`, aucun bouton « Préparer » et aucun appel ; aucun bouton
 * « Lever » ; projet en lecture et copie partielle dits ; « Annuler » ne retire pas une exécution modifiée depuis.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { CHANGED_SINCE, NO_RIGHT, prepareCampaign, undoPreparation, type QualityCall } from '../../src/renderer/features/quality/prepare';
import { LIFT_HINT, PARTIAL_TEXT, PreparePanel, READ_ONLY_TEXT, RecetteView, qualityAvailable } from '../../src/renderer/features/quality/RecetteTab';
import { item } from '../fixtures/bao14/items';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;
const items: Item[] = [
  item('t1', 'cas_test', 'a_executer'),
  item('c1', 'campagne', 'en_cours', { fin: '2026-11-30' }, { ref: 'CP-1' }),
  item('x1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }),
  item('r1', 'reserve', 'bloquante', { campagne: 'c1' }, { ref: 'RS-1', createdBy: 'Bruno' }),
  item('r2', 'reserve', 'levee', {}, { ref: 'RS-2' }),
];
const project = (extra: Partial<Project> = {}) => ({ id: 'p1', status: 'active', ...extra }) as Project;

function view(p: Partial<Project> = {}, prepare: unknown = null): string {
  const ctx = { openItem: () => undefined, items, project: project(p) };
  return renderToStaticMarkup(createElement(RecetteView, { ctx, def, config, overview: qualityOverview(def, config, items), decisions: [], prepare: prepare as never }));
}

const panel = (permission: 'yes' | 'no' | 'partial', call: QualityCall) =>
  renderToStaticMarkup(createElement(PreparePanel, { projectId: 'p1', config, campaigns: [items[1]!], tests: [items[0]!], decision: { permission, account: undefined }, call }));

describe('disponibilité', () => {
  it('onglet seulement si le bloc est valide', () => {
    expect(qualityAvailable(def)).toBe(true);
    expect(qualityAvailable(cycleVCopie())).toBe(false);
    expect(qualityAvailable(methodeRecette('x', { reserves: { typeKey: 'inexistant' } }))).toBe(false);
  });
});

describe('droit d’écrire', () => {
  it('sans droit `items.create` (non, partiel) : aucun bouton « Préparer », aucun appel', async () => {
    const call = vi.fn() as unknown as QualityCall;
    expect(panel('no', call)).toBe('');
    expect(panel('partial', call)).toBe('');
    expect(await prepareCampaign(call, { permission: 'no' }, { projectId: 'p1', config, campaignId: 'c1', tests: [items[0]!] })).toEqual({ created: [], error: NO_RIGHT });
    expect(call).not.toHaveBeenCalled();
  });

  it('avec le droit : le bouton est offert', () => {
    expect(panel('yes', vi.fn() as unknown as QualityCall)).toContain('Préparer');
  });
});

describe('écran', () => {
  it('aucun bouton « Lever » ; compteurs des réserves ; auteur et origine', () => {
    const html = view();
    expect(html).not.toMatch(/>\s*Lever\b/);
    expect(html).toContain(LIFT_HINT);
    expect(html).toContain('data-reserves="blocked"');
    expect(html).toMatch(/Bloquantes : <strong>1<\/strong>/);
    expect(html).toMatch(/Levées : <strong>1<\/strong>/);
    expect(html).toContain('Bruno');
    expect(html).toContain('data-campaign="CP-1"');
  });

  it('projet en lecture : une phrase le dit, la préparation n’est pas montrée', () => {
    const html = view({ status: 'archived' } as Partial<Project>, createElement('div', null, 'PANNEAU'));
    expect(html).toContain(READ_ONLY_TEXT);
    expect(html).not.toContain('PANNEAU');
    expect(view({}, createElement('div', null, 'PANNEAU'))).toContain('PANNEAU');
  });

  it('copie partielle : les compteurs portent sur les éléments visibles, et l’écran le dit', () => {
    expect(view({ copy: true } as Partial<Project>)).toContain(PARTIAL_TEXT);
  });
});

describe('préparer et annuler', () => {
  it('une exécution par cas de test, champs de lien remplis ; annuler met à la corbeille sauf ce qui a changé', async () => {
    const created: Item[] = [];
    const deleted: string[] = [];
    const call = (async (m: string, p: Record<string, unknown>) => {
      if (m === 'items.create') {
        const it = item(`n${created.length}`, String(p.typeKey), 'a_executer', p.fields as Record<string, unknown>, { ref: `EXE-${created.length + 1}`, rev: 1 });
        created.push(it);
        return it;
      }
      if (m === 'items.get') return { ...created.find((c) => c.id === p.id)!, rev: p.id === 'n1' ? 2 : 1 };
      if (m === 'items.delete') {
        deleted.push(String(p.id));
        return null;
      }
      throw new Error(`appel inattendu ${m}`);
    }) as unknown as QualityCall;
    const tests = [items[0]!, item('t2', 'cas_test', 'a_executer')];
    const r = await prepareCampaign(call, { permission: 'yes' }, { projectId: 'p1', config, campaignId: 'c1', tests });
    expect(r.error).toBeNull();
    expect(r.created.map((c) => c.fields)).toEqual([
      { cas_test: 't1', campagne: 'c1' },
      { cas_test: 't2', campagne: 'c1' },
    ]);
    const u = await undoPreparation(call, r.created);
    expect(deleted).toEqual(['n0']);
    expect(u.kept).toEqual([{ ref: 'EXE-2', why: CHANGED_SINCE }]);
  });

  it('échec en cours de route : ce qui a été créé est rendu', async () => {
    let n = 0;
    const call = (async () => {
      if (n++ === 0) return item('n0', 'execution', 'a_executer', {}, { ref: 'EXE-1' });
      throw new Error('refusé');
    }) as unknown as QualityCall;
    const r = await prepareCampaign(call, { permission: 'yes' }, { projectId: 'p1', config, campaignId: 'c1', tests: [items[0]!, item('t2', 'cas_test', null)] });
    expect(r.created.map((c) => c.ref)).toEqual(['EXE-1']);
    expect(r.error).toContain('refusé');
  });
});
