/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e) — écran « Diffuser… » de l'onglet « Points d'avancement ».
 * - Droits (`reportRightsOf`, la règle de l'écran) : « Diffuser… » seulement avec le droit de changer le point, de lister les documents
 *   et d'importer un document et une version ; bouton absent sinon (Bob, Chloé).
 * - Type absent : méthode sans type « document » → la fenêtre le dit, aucun bouton « Diffuser ».
 * - Étapes (`diffuse-steps.ts`, celles de la fenêtre) : export puis rangement puis empreinte puis rattachement ; empreinte différente →
 *   rien n'est rattaché ; rattachement refusé (conflit) → « Réessayer le rattachement » ne rejoue que `report.get` et `report.update`,
 *   jamais un second export ni un second `documents.importFile`. Seconde diffusion : `documents.importVersion` du même document.
 * - Phrase de la fenêtre : « Ce n'est pas une approbation » (Q16, choix de la session).
 *
 * Rendu statique (`react-dom/server`, sans DOM), même double de `useQuery` que `mandat-l3-4-lecteur-partiel.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ProgressReportSummary } from '../../src/core/contracts/api/reports';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({
  data: [] as unknown[],
  next: 0,
  rights: null as null | object,
}));

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => {
    const i = Q.next++;
    return { data: Q.data[i], error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/features/reports/data', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useReportRights: () => Q.rights,
}));
vi.mock('../../src/renderer/components/permissions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  permissionFor: async () => 'yes',
  callIfAllowed: () => Promise.resolve(null),
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ReportsTab } = await import('../../src/renderer/features/reports/ReportsTab');
const { DiffuseDialog } = await import('../../src/renderer/features/reports/DiffuseDialog');
const { reportRightsOf } = await import('../../src/renderer/features/reports/data');
const steps = await import('../../src/renderer/features/reports/diffuse-steps');
const { withRecommendedDocuments } = await import('../../src/core/documents/recommended');
const { simpleMethod_1_3_0 } = await import('../../src/core/methods/builtin');

const withDocs: MethodDefinition = withRecommendedDocuments({ ...simpleMethod_1_3_0, key: 'test.l34b', version: '1.0.0' });
const noDocs: MethodDefinition = { ...simpleMethod_1_3_0, key: 'test.l34b-sans', version: '1.0.0' };
const report: ProgressReportSummary = { id: 'r1', projectId: 'p', reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité de janvier', createdAt: '', createdBy: 'Camille', updatedAt: '', updatedBy: 'Camille', rev: 3 };

function tab(rights: object | null): string {
  Q.rights = rights;
  Q.data = [[report]];
  Q.next = 0;
  const ctx = {
    project: { id: 'p', name: 'Tablettes', code: null, status: 'active', methodKey: withDocs.key, methodVersion: withDocs.version },
    method: { key: withDocs.key, version: withDocs.version, name: withDocs.name, definition: withDocs },
    items: [],
    moduleData: {},
    openItem: () => undefined,
    showView: () => undefined,
    showTab: () => undefined,
    createItem: () => undefined,
  } as never;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(ReportsTab, { ctx })));
}

const dialog = (def: MethodDefinition) =>
  renderToStaticMarkup(createElement(DiffuseDialog, { projectId: 'p', projectName: 'Tablettes', def, report, annex: undefined, onClose: () => undefined }));

/** Double de l'API : réponses données, appels relevés ; `updateFails` : nombre de `report.update` refusés d'abord. */
function fakeApi(opts: { sha?: string; updateFails?: number } = {}) {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  let fails = opts.updateFails ?? 0;
  let versions = 0;
  const call = (async (method: string, params: Record<string, unknown>) => {
    calls.push({ method, params });
    if (method.startsWith('report.export')) return { fileName: 'r.pdf', written: { path: '/sortie/r.pdf', size: 10, sha256: 'b'.repeat(64), replaced: false } };
    if (method === 'documents.importFile' || method === 'documents.importVersion') {
      versions++;
      return { item: { id: 'doc1', ref: 'DOC-7', title: 'Édition diffusée — point du 14/01/2027' }, versions: Array.from({ length: versions }, (_, i) => ({ id: `v${i + 1}`, version: i + 1, sha256: opts.sha ?? 'b'.repeat(64) })) };
    }
    if (method === 'report.get') return { ...report, rev: 4, weather: 'bad', weatherNote: 'Changé ailleurs' };
    if (method === 'report.update') {
      if (fails-- > 0) throw Object.assign(new Error('Ce point d’avancement a été modifié entre-temps : rechargez-le avant d’enregistrer.'), { code: 'CONFLICT' });
      return { ...report, rev: Number(params.rev) + 1 };
    }
    throw new Error(`appel inattendu ${method}`);
  }) as unknown as import('../../src/renderer/features/reports/diffuse-steps').Caller;
  const count = (m: string) => calls.filter((c) => c.method === m).length;
  return { call, calls, count };
}

const store = (api: ReturnType<typeof fakeApi>, documentId: string | null = null) =>
  steps.storeExport(api.call, { projectId: 'p', report, kind: 'pdf', typeKey: 'document', documentId, target: { path: '/sortie/r.pdf', replaceConfirmed: false }, sections: [] });

describe('mandat-l3-4b — « Diffuser… » (écran)', () => {
  it('droits : bouton présent avec tous les droits ; absent pour Bob (ne change pas le point) et Chloé (n’importe pas de document)', () => {
    const all = (m: string) => ['report.create', 'report.update', 'report.remove', 'documents.list', 'documents.importFile', 'documents.importVersion'].includes(m);
    expect(reportRightsOf(all)).toMatchObject({ diffuse: true, addPieces: true });
    expect(reportRightsOf((m) => m === 'documents.list')).toMatchObject({ update: false, diffuse: false, addPieces: false });
    expect(reportRightsOf((m) => m === 'report.update' || m === 'documents.list')).toMatchObject({ diffuse: false, addPieces: true });
    expect(tab(reportRightsOf(all))).toContain('Diffuser…');
    expect(tab(reportRightsOf((m) => m === 'documents.list'))).not.toContain('Diffuser…');
    expect(tab(reportRightsOf((m) => m === 'report.update' || m === 'documents.list'))).not.toContain('Diffuser…');
    expect(tab(null)).not.toContain('Diffuser…');
  });

  it('phrase de la fenêtre : diffuser n’est pas approuver ; PDF choisi par défaut', () => {
    const page = dialog(withDocs);
    expect(page).toContain('Ce n’est pas une approbation');
    expect(page).toMatch(/checked="" value="pdf"/);
    expect(page).toContain('>Diffuser</button>');
  });

  it('type absent : la méthode n’a aucun type « document » → dit, aucun bouton « Diffuser » actif', () => {
    expect(steps.editionType(noDocs)).toBeNull();
    expect(steps.editionType(withDocs)).toMatchObject({ key: 'document' });
    const page = dialog(noDocs);
    expect(page).toContain('aucun type de document');
    expect(page).toMatch(/<button[^>]*disabled=""[^>]*>Diffuser<\/button>/);
  });

  it('étapes : export, rangement, empreinte, rattachement ; seconde diffusion = nouvelle version du même document', async () => {
    const api = fakeApi();
    const stored = await store(api);
    expect(stored).toEqual({ documentId: 'doc1', versionId: 'v1', version: 1, ref: 'DOC-7', title: 'Édition diffusée — point du 14/01/2027' });
    expect(api.calls.map((c) => c.method)).toEqual(['report.exportPdf', 'documents.importFile']);
    await steps.attachEdition(api.call, report.id, stored, report);
    const update = api.calls.at(-1)!;
    expect(update).toEqual({ method: 'report.update', params: { id: 'r1', weather: 'watch', weatherNote: 'Comité de janvier', rev: 3, edition: { documentId: 'doc1', versionId: 'v1' } } });
    // Aucun chemin local dans `report.update` (l'opération reste captée).
    expect(JSON.stringify(update.params)).not.toContain('/sortie/');
    const again = await store(api, steps.editionDocument({ editions: [{ documentId: 'doc1', versionId: 'v1', version: 1, fileName: 'r.pdf', sha256: 'b'.repeat(64), size: 10, at: '' }], addedPieces: [] }));
    expect(api.count('documents.importVersion')).toBe(1);
    expect(again.version).toBe(2);
  });

  it('empreinte différente : erreur dite, rien n’est rattaché', async () => {
    const api = fakeApi({ sha: 'c'.repeat(64) });
    const err = await store(api).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(steps.DiffuseError);
    expect((err as Error).message).toContain('n’a pas la même empreinte');
    expect(api.count('report.update')).toBe(0);
  });

  it('rattachement refusé (conflit) puis « Réessayer le rattachement » : seul `report.update` est rejoué, après relecture du point ; aucun second import', async () => {
    const api = fakeApi({ updateFails: 1 });
    const stored = await store(api);
    await expect(steps.attachEdition(api.call, report.id, stored, report)).rejects.toThrow('modifié entre-temps');
    expect(steps.attachFailedMessage(stored, 'Conflit.')).toContain('Réessayer le rattachement');
    const done = await steps.attachEdition(api.call, report.id, stored);
    expect(done.rev).toBe(5);
    expect(api.calls.slice(-2).map((c) => c.method)).toEqual(['report.get', 'report.update']);
    // Le point relu : météo et commentaire d'aujourd'hui, inchangés par le rattachement ; révision relue.
    expect(api.calls.at(-1)!.params).toMatchObject({ weather: 'bad', weatherNote: 'Changé ailleurs', rev: 4, edition: { documentId: 'doc1', versionId: 'v1' } });
    expect(api.count('documents.importFile')).toBe(1);
    expect(api.count('report.exportPdf')).toBe(1);
  });
});
