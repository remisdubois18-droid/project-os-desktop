/**
 * BAO-14 étape 2 — onglet « Recette » : bouton « Préparer » ; aucun bouton
 * « Lever » ; projet en lecture et copie partielle dits ; « Annuler » ne retire pas une exécution modifiée depuis.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { RESERVE_LINK_KIND } from '../../src/core/deliverables/follow-up';
import { phasesMethod } from '../../src/core/methods/builtin';
import { qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { ALREADY_PREPARED, CHANGED_SINCE, prepareCampaign, undoPreparation, type QualityCall } from '../../src/renderer/features/quality/prepare';
import { ANOMALIES_ALL_CAMPAIGNS, ANOMALIES_SCOPE_HINT, LIFT_HINT, PARTIAL_TEXT, PrepareOutcome, PreparePanel, READ_ONLY_TEXT, RecetteView, qualityAvailable } from '../../src/renderer/features/quality/RecetteTab';
import { item, link } from '../fixtures/bao14/items';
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

function view(p: Partial<Project> = {}, prepare: unknown = null, overview = qualityOverview(def, config, items)): string {
  const ctx = { openItem: () => undefined, items, project: project(p) };
  return renderToStaticMarkup(createElement(RecetteView, { ctx, def, config, overview, decisions: [], prepare: prepare as never }));
}

const panel = (call: QualityCall) =>
  renderToStaticMarkup(createElement(PreparePanel, { projectId: 'p1', config, campaigns: [items[1]!], tests: [items[0]!], executions: [], call }));

describe('disponibilité', () => {
  it('onglet seulement si le bloc est valide', () => {
    expect(qualityAvailable(def)).toBe(true);
    expect(qualityAvailable(cycleVCopie())).toBe(false);
    expect(qualityAvailable(methodeRecette('x', { reserves: { typeKey: 'inexistant' } }))).toBe(false);
  });
});

describe('préparer', () => {
  it('le bouton est offert', () => {
    expect(panel(vi.fn() as unknown as QualityCall)).toContain('Préparer');
  });
});

describe('écran', () => {
  it('aucun bouton « Lever » ; compteurs des réserves ; auteur et origine', () => {
    const html = view();
    expect(html).not.toMatch(/>\s*Lever\b/);
    expect(html).toContain(LIFT_HINT);
    expect(html).toContain('data-reserves="blocked"');
    // D-1513 : mêmes mots et même compte que « Réserves et visites ».
    expect(html).toMatch(/À lever : <strong>\d<\/strong>/);
    expect(html).toMatch(/Dont bloquantes : <strong>1<\/strong>/);
    expect(html).toMatch(/Levées : <strong>1<\/strong>/);
    expect(html).toContain('Bruno');
    expect(html).toContain('data-campaign="CP-1"');
  });

  it('réserve née d’un livrable validé avec réserves : le livrable est son origine, cliquable ; supprimé, il n’est plus dit', () => {
    const phases = resolveQualityConfig(phasesMethod).config!;
    const mine = [item('l1', 'livrable', 'valide', {}, { ref: 'L-1', title: 'Cahier de paramétrage' }), item('rs', 'reserve', 'ouverte', {}, { ref: 'RS-9' })];
    const origin = (list: Item[]) => {
      const ctx = { openItem: () => undefined, items: list, project: project() };
      const overview = qualityOverview(phasesMethod, phases, list, [link('rs', 'l1', RESERVE_LINK_KIND)]);
      const html = renderToStaticMarkup(createElement(RecetteView, { ctx, def: phasesMethod, config: phases, overview, decisions: [], prepare: null }));
      return /data-reserve="RS-9"[^]*<td>([^]*?)<\/td><\/tr>/.exec(html)![1]!;
    };
    expect(origin(mine)).toMatch(/Livrable <button[^>]*aria-label="L-1 Cahier de paramétrage — ouvrir la fiche"/);
    expect(origin([{ ...mine[0]!, deletedAt: '2026-11-02T00:00:00.000Z' }, mine[1]!])).toContain('—');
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
    const r = await prepareCampaign(call, { projectId: 'p1', config, campaignId: 'c1', tests, executions: [] });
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
    const r = await prepareCampaign(call, { projectId: 'p1', config, campaignId: 'c1', tests: [items[0]!, item('t2', 'cas_test', null)], executions: [] });
    expect(r.created.map((c) => c.ref)).toEqual(['EXE-1']);
    expect(r.error).toContain('refusé');
  });

  it('un cas de test déjà préparé dans la campagne n’y reçoit pas une seconde exécution ; c’est dit', async () => {
    const calls: unknown[] = [];
    const call = (async (_m: string, p: Record<string, unknown>) => {
      calls.push(p);
      return item(`n${calls.length}`, 'execution', 'a_executer', p.fields as Record<string, unknown>, { ref: `EXE-${calls.length}` });
    }) as unknown as QualityCall;
    const t2 = item('t2', 'cas_test', 'a_executer', {}, { ref: 'CT-2' });
    const t1 = { ...items[0]!, ref: 'CT-1' };
    // x1 exécute déjà t1 dans c1 ; une exécution de t2 dans une AUTRE campagne n'empêche rien ; une exécution à la corbeille non plus.
    const executions = [items[2]!, item('x7', 'execution', 'a_executer', { cas_test: 't2', campagne: 'c9' }), item('x8', 'execution', 'a_executer', { cas_test: 't2', campagne: 'c1' }, { deletedAt: '2026-11-02T00:00:00.000Z' })];
    const r = await prepareCampaign(call, { projectId: 'p1', config, campaignId: 'c1', tests: [t1, t2], executions });
    expect(r.created.map((c) => c.fields)).toEqual([{ cas_test: 't2', campagne: 'c1' }]);
    expect(r.skipped).toEqual(['CT-1']);
    const out = renderToStaticMarkup(createElement(PrepareOutcome, { done: r, undone: null, busy: false, onUndo: () => undefined }));
    expect(out).toContain(`CT-1 : ${ALREADY_PREPARED}.`);
    expect(out).toContain('Annuler');
  });
});

describe('anomalies par campagne : portée dite à l’écran', () => {
  it('lien vers le cas de test : colonne « toutes campagnes » et phrase d’explication', () => {
    const html = view();
    expect(html).toMatch(/<th scope="col"[^>]*><button[^>]*>Anomalies ouvertes sur ses cas de test \(toutes campagnes\)<\/button><\/th>/);
    expect(ANOMALIES_ALL_CAMPAIGNS).toBe('Anomalies ouvertes sur ses cas de test (toutes campagnes)');
    expect(html).toContain(ANOMALIES_SCOPE_HINT);
  });

  it('lien vers l’exécution : colonne « Anomalies ouvertes », sans la phrase', () => {
    const o = qualityOverview(def, config, items);
    const html = view({}, null, { ...o, anomalyScope: 'campaign' });
    expect(html).toMatch(/<th scope="col"[^>]*><button[^>]*>Anomalies ouvertes<\/button><\/th>/);
    expect(html).not.toContain(ANOMALIES_SCOPE_HINT);
  });
});
