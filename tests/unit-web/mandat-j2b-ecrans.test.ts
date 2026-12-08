/**
 * Mandat D-288, tranche j2b (vague 4) — écrans, rendu statique (`renderToStaticMarkup`), lectures simulées.
 *
 * - Studio (`StepDeliverables`) : la case « Un visa « Favorable avec réserves » ne suffit pas » sous les rôles, au niveau « visas »
 *   seulement ; cochée quand la méthode l'exclut ; dite en lecture seule.
 * - « Documents à fournir » (`ExpectedDocuments`) : le manque « avec réserves » et l'endroit où agir ; le nombre de sections « à
 *   rédiger » de la version qui fait preuve ; la lecture `readSectionsToWrite` (DOCX seulement, `callIfAllowed`, jamais 0 sur échec).
 * - Encart « Visas » (`VisaPanelView`) : « 3 sections à rédiger dans la version 2 — le visa reste possible » sur le circuit et près
 *   de la version à viser ; rien quand le nombre n'est pas lu.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocReviewCircuit, DocReviewList } from '../../src/core/contracts/api/docReviews';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DeliverableEvidence } from '../../src/core/contracts/method-v2';
import { phasesMethod } from '../../src/core/methods/builtin';
import { evidenceFactsOf } from '../../src/core/domain/obligations';
import { VisaPanelView, type VisaPanelViewProps } from '../../src/renderer/features/docreviews/VisaPanelView';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const mocks = vi.hoisted(() => ({ queries: [] as unknown[], n: 0, fetchers: [] as (() => Promise<unknown>)[], call: vi.fn(), callIfAllowed: vi.fn(), permissionFor: vi.fn() }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => Promise<unknown>) => {
    mocks.fetchers.push(fetcher);
    const data = mocks.queries.length ? mocks.queries[mocks.n++ % mocks.queries.length] : undefined;
    return { data, loading: false, error: null, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: mocks.call }));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({ ...(await orig<object>()), callIfAllowed: mocks.callIfAllowed, permissionFor: mocks.permissionFor }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, info: () => undefined, error: () => undefined }) }));
vi.mock('../../src/renderer/features/studio/ArchiveDialogs', () => ({ useCan: () => false }));

const { StepDeliverables, evidenceText } = await import('../../src/renderer/features/studio/StepDeliverables');
const { ExpectedDocuments, readCarrierSections, readSectionsToWrite, whereToProvide } = await import('../../src/renderer/features/projects/ExpectedDocuments');
const { loadVisaPanel, loadVisaSections } = await import('../../src/renderer/features/docreviews/VisaPanel');

function methode(evidence: DeliverableEvidence): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.j2b';
  d.formatVersion = 2;
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: d.objectTypes[0].workflow, fields: [] });
  d.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: d.phases[0].key, typeKey: 'pv', obligation: 'required', evidence }];
  return d as MethodDefinition;
}
const VISA: DeliverableEvidence = { level: 'visa', visaRoles: ['sponsor'] };
const EXCLU: DeliverableEvidence = { ...VISA, reserves: 'excluded' };
const CASE = 'Un visa « Favorable avec réserves » ne suffit pas';

beforeEach(() => {
  mocks.queries = [];
  mocks.n = 0;
  mocks.fetchers = [];
  mocks.permissionFor.mockReset();
  mocks.call.mockReset();
  mocks.callIfAllowed.mockReset();
});

describe('Studio — la case des réserves', () => {
  const studio = (def: MethodDefinition, canEdit = true) => renderToStaticMarkup(createElement(StepDeliverables, { def, stepKey: def.phases[0]!.key, canEdit, onChange: () => undefined }));

  it('au niveau « visas » : la case est sous les rôles, non cochée par défaut, cochée quand la méthode exclut les réserves', () => {
    const off = studio(methode(VISA));
    expect(off).toContain(CASE);
    expect(off).toMatch(/<input type="checkbox" aria-label="Un visa « Favorable avec réserves » ne suffit pas pour le document « PV de recette »"\/>/);
    const on = studio(methode(EXCLU));
    expect(on).toMatch(/aria-label="Un visa « Favorable avec réserves » ne suffit pas pour le document « PV de recette »" checked=""/);
    // Sous les rôles : après la case du rôle « Sponsor ».
    expect(on.indexOf('Visa du rôle « Sponsor »')).toBeLessThan(on.indexOf(CASE));
  });

  it('hors du niveau « visas », aucune case ; en lecture seule, l’option est dite', () => {
    expect(studio(methode({ level: 'version' }))).not.toContain(CASE);
    expect(studio(methode(EXCLU), false)).toContain(`preuve exigée : Visas nominatifs (Sponsor) sur la version courante — ${CASE}`);
    expect(evidenceText(methode(VISA), methode(VISA).deliverables![0]!)).toBe('Visas nominatifs (Sponsor) sur la version courante');
  });
});

describe('« Documents à fournir » — manque « avec réserves », où agir, sections à rédiger', () => {
  const item = (o: Partial<Item> = {}): Item => ({ id: 'pv1', ref: 'PV-1', title: 'PV de recette', typeKey: 'pv', methodElement: 'doc_pv', state: 'done', deletedAt: null, rev: 3, fields: {} } as unknown as Item);
  const render = (def: MethodDefinition, verdict: string, sections: Map<string, { current: number | null; counts: Map<number, number> }>) => {
    const workflow = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'pv')!.workflow)!;
    const done = workflow.states.find((s) => s.category === 'done')!.key;
    const it = { ...item(), state: done } as Item;
    const facts = evidenceFactsOf({ versions: [{}, {}], currentVersion: 2, lastValidatedVersion: 2 }, [{ version: 2, state: 'open', reviewers: [{ accountId: null, name: 'Marie Martin', verdict }] }]);
    mocks.queries = [{ expected: undefined, roles: [{ key: 'sponsor', label: 'Sponsor', person: 'Marie Martin', accountId: null }] }, { documents: new Map([['pv1', facts]]), details: new Map() }, sections];
    const ctx = { project: { id: 'p1', rev: 1, status: 'active' }, method: { definition: def }, items: [it], openItem: () => undefined } as Souple;
    return renderToStaticMarkup(createElement(ExpectedDocuments, { ctx, phaseKey: def.phases[0]!.key }));
  };

  it('visa avec réserves exclu : le manque est dit, avec l’endroit où agir (changer le visa dans l’encart « Visas »)', () => {
    const html = render(methode(EXCLU), 'favorable_with_reserves', new Map());
    expect(html).toContain('data-expected-document="missing"');
    expect(html).toContain('visa de Marie Martin (« Sponsor ») avec réserves sur la version 2 : la méthode demande un visa favorable sans réserve');
    expect(html).toContain('Où : faites changer le visa en « Favorable » dans l’encart « Visas » de la fiche du document');
    expect(html).toContain(`preuve exigée : Visas nominatifs (Sponsor) sur la version courante — ${CASE}`);
    expect(whereToProvide(['reserves', 'reserves'])).toBe('faites changer le visa en « Favorable » dans l’encart « Visas » de la fiche du document (l’ancien visa reste dans l’historique)');
  });

  it('preuve faite : le nombre de sections de la version qui fait preuve est dit ; il ne change pas « Fourni »', () => {
    const html = render(methode(VISA), 'favorable_with_reserves', new Map([['pv1', { current: 2, counts: new Map([[1, 13], [2, 11]]) }]]));
    expect(html).toContain('data-expected-document="provided"');
    expect(html).toContain('Fourni (version 2)');
    expect(html).toContain('11 sections à rédiger dans la version 2 (pour information : le jalon n’en dépend pas)');
    expect(html).not.toContain('13 sections');
  });

  it('relance 1 — nombre pas encore lu (requête à part en cours) : l’état de la preuve s’affiche déjà', () => {
    const html = render(methode(EXCLU), 'favorable_with_reserves', undefined as never);
    expect(html).toContain('visa de Marie Martin (« Sponsor ») avec réserves sur la version 2');
    expect(html).not.toContain('vérification de la pièce en cours');
    expect(html).not.toContain('à rédiger');
  });

  it('nombre non lu (refus, panne, pas un DOCX) : rien n’est dit', () => {
    const html = render(methode(VISA), 'favorable', new Map([['pv1', { current: 2, counts: new Map() }]]));
    expect(html).toContain('data-expected-document="provided"');
    expect(html).not.toContain('à rédiger');
  });
});

describe('readSectionsToWrite — DOCX seulement, sous l’aperçu des droits, jamais 0 sur échec', () => {
  const v = (fileName = 'PV.docx', intact = true) => ({ id: 'v2', fileName, intact });
  const MARK = '[Valeur absente : À rédiger — contexte]';
  const doc = { editable: true, blocks: [{ kind: 'text', text: MARK, links: [{ key: 'contexte', text: MARK, missing: true }], spans: [] }] };

  it('lit la version désignée par documents.readNative avec callIfAllowed', async () => {
    mocks.callIfAllowed.mockResolvedValue(doc);
    expect(await readSectionsToWrite('p1', 'd1', v())).toBe(1);
    expect(mocks.callIfAllowed).toHaveBeenCalledWith('documents.readNative', { documentId: 'd1', versionId: 'v2' }, 'p1');
    expect(mocks.call).not.toHaveBeenCalled();
  });

  it('accès limité : droit refusé (callIfAllowed rend null, sans appel) — aucun nombre', async () => {
    mocks.callIfAllowed.mockResolvedValue(null);
    expect(await readSectionsToWrite('p1', 'd1', v())).toBeNull();
  });

  it('M5 — échec de lecture, fichier altéré, pas un DOCX, version absente : null, jamais 0 ; aucun appel sans DOCX intact', async () => {
    mocks.callIfAllowed.mockRejectedValue(new Error('Fichier altéré'));
    expect(await readSectionsToWrite('p1', 'd1', v())).toBeNull();
    mocks.callIfAllowed.mockReset();
    expect(await readSectionsToWrite('p1', 'd1', v('PV.pdf'))).toBeNull();
    expect(await readSectionsToWrite('p1', 'd1', v('PV.docx', false))).toBeNull();
    expect(await readSectionsToWrite('p1', 'd1', undefined)).toBeNull();
    expect(mocks.callIfAllowed).not.toHaveBeenCalled();
    mocks.callIfAllowed.mockResolvedValue({ editable: false, refusal: 'Seul un document Word', blocks: [] });
    expect(await readSectionsToWrite('p1', 'd1', v())).toBeNull();
  });
});

describe('Encart « Visas » — sections à rédiger, le visa reste possible', () => {
  const circuit = (o: Partial<DocReviewCircuit> = {}): DocReviewCircuit => ({
    id: 'c1', documentId: 'd1', version: 2, versionId: 'v2', dueOn: null, state: 'open', openedByName: 'Claire', openedAt: '2026-12-07T09:00:00.000Z', endedByName: null, endedAt: null, rev: 1,
    reviewers: [{ id: 'r1', position: 0, accountId: null, name: 'Marie Martin', verdict: 'favorable_with_reserves', reason: 'Deux anomalies', inscribed: true, source: 'courriel', givenByName: 'Claire', givenAt: '2026-12-07T10:00:00.000Z', changeCause: null, canGive: false, canInscribe: false, canChange: true }],
    ...o,
  });
  const list = (circuits: DocReviewCircuit[]): DocReviewList => ({ documentId: 'd1', team: false, circuits });
  const props = (o: Partial<VisaPanelViewProps>): VisaPanelViewProps => ({
    list: list([circuit()]), versions: [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }], currentVersion: 2, canWrite: true, people: null,
    mode: { kind: 'idle' }, busy: false, error: null, fieldError: null, notice: null, onMode: () => undefined, onSubmit: () => undefined, ...o,
  });
  const html = (o: Partial<VisaPanelViewProps>) => renderToStaticMarkup(createElement(VisaPanelView, props(o)));

  it('sur le circuit : « 3 sections à rédiger dans la version 2 — le visa reste possible »', () => {
    const out = html({ sections: new Map([[2, 3]]) });
    expect(out).toContain('3 sections à rédiger dans la version 2 — le visa reste possible');
    // Le visa reste possible : les gestes du relecteur sont toujours proposés.
    expect(out).toContain('data-testid="visa-change-r1"');
  });

  it('près de « Version à viser » : le nombre de la version choisie', () => {
    const out = html({ list: list([]), sections: new Map([[1, 13]]), mode: { kind: 'open', draft: { versionId: 'v1', reviewers: [], extra: '', dueOn: '' } } as Souple });
    expect(out).toContain('Version à viser');
    expect(out).toContain('13 sections à rédiger dans la version 1 — le visa reste possible');
  });

  it('nombre non lu, ou nul : rien n’est dit ; circuits précédents : le nombre de leur version', () => {
    expect(html({})).not.toContain('à rédiger');
    expect(html({ sections: new Map() })).not.toContain('à rédiger');
    expect(html({ sections: new Map([[2, 0]]) })).not.toContain('à rédiger');
    const past = html({ list: list([circuit({ id: 'c0', version: 1, state: 'closed', endedAt: '2026-12-07T11:00:00.000Z', endedByName: 'Claire' })]), sections: new Map([[1, 13]]) });
    expect(past).toContain('13 sections à rédiger dans la version 1');
  });

  it('accès limité : visas non lus par le compte — ni nombre ni version', () => {
    const out = html({ list: null, versions: null, currentVersion: null, sections: new Map([[2, 3]]) });
    expect(out).not.toContain('à rédiger');
    expect(out).not.toContain('version 2');
  });
});

describe('« Documents à fournir » — chargeur réel des faits et des sections (relecture j2b)', () => {
  /** Deux documents attendus : « PV de recette » (preuve exigée) et « Note » (déclaration simple), chacun avec un porteur. */
  function deux(evidence: DeliverableEvidence): { ctx: Souple } {
    const def: Souple = methode(evidence);
    def.deliverables.push({ id: 'doc_note', label: 'Note', phase: def.phases[0].key, typeKey: 'pv', obligation: 'required' });
    const items = [
      { id: 'pv1', ref: 'PV-1', title: 'PV de recette', typeKey: 'pv', methodElement: 'doc_pv', state: 'x', deletedAt: null, rev: 1, fields: {} },
      { id: 'note1', ref: 'PV-2', title: 'Note', typeKey: 'pv', methodElement: 'doc_note', state: 'x', deletedAt: null, rev: 1, fields: {} },
    ];
    return { ctx: { project: { id: 'p1', rev: 1, status: 'active' }, method: { definition: def }, items, openItem: () => undefined } };
  }
  const detail = { versions: [{ id: 'v1', version: 1, fileName: 'PV.docx', intact: true }, { id: 'v2', version: 2, fileName: 'PV.docx', intact: true }], currentVersion: 2, lastValidatedVersion: 1 };
  async function charge(evidence: DeliverableEvidence): Promise<Souple> {
    const { ctx } = deux(evidence);
    mocks.call.mockImplementation(async (m: string) => (m === 'documents.get' ? detail : { circuits: [] }));
    mocks.callIfAllowed.mockResolvedValue({ editable: true, blocks: [] });
    renderToStaticMarkup(createElement(ExpectedDocuments, { ctx, phaseKey: ctx.method.definition.phases[0].key }));
    // Requête des faits de la preuve : aucune lecture en blocs (relance 1 : le nombre se lit à part).
    const faits = (await mocks.fetchers[1]!()) as Souple;
    expect(mocks.callIfAllowed).not.toHaveBeenCalled();
    // Requête du nombre, sur les faits lus (nouveau rendu, comme après le chargement).
    mocks.queries = [undefined, faits, undefined];
    mocks.n = 0;
    mocks.fetchers = [];
    renderToStaticMarkup(createElement(ExpectedDocuments, { ctx, phaseKey: ctx.method.definition.phases[0].key }));
    return { faits, sections: await mocks.fetchers[2]!() };
  }
  const lus = () => mocks.callIfAllowed.mock.calls.map((c) => [c[1].documentId, c[1].versionId]);

  it('déclaration simple : aucune lecture (ni fiche, ni blocs) ; visas sur la version courante : la seule version courante lue', async () => {
    const r = await charge(VISA);
    expect(mocks.call.mock.calls.map((c) => c[1].documentId)).not.toContain('note1');
    expect(lus()).toEqual([['pv1', 'v2']]);
    expect(r.sections.get('pv1')).toEqual({ current: 2, counts: new Map([[2, 0]]) });
    expect(r.sections.has('note1')).toBe(false);
  });

  it('version identifiée (ou visas de la version validée) : la version validée est lue aussi', async () => {
    await charge({ level: 'version' });
    expect(lus()).toEqual([['pv1', 'v2'], ['pv1', 'v1']]);
    mocks.callIfAllowed.mockReset();
    mocks.fetchers = [];
    mocks.queries = [];
    await charge({ ...VISA, visaOf: 'validated' });
    expect(lus()).toEqual([['pv1', 'v2'], ['pv1', 'v1']]);
  });

  it('readCarrierSections : panne de lecture d’une version — rien pour elle ; porteur sans fiche lue — rien', async () => {
    mocks.callIfAllowed.mockImplementation(async (_m: string, p: { versionId: string }) => {
      if (p.versionId === 'v1') throw new Error('Le fichier de la version 1 a été altéré sur le disque.');
      return { editable: true, blocks: [] };
    });
    const r = await readCarrierSections('p1', [{ id: 'doc_pv', evidence: { level: 'version' } }], [{ id: 'pv1', methodElement: 'doc_pv' }, { id: 'x', methodElement: 'doc_pv' }], new Map([['pv1', detail as Souple]]));
    expect(r).toEqual(new Map([['pv1', { current: 2, counts: new Map([[2, 0]]) }]]));
  });
});

describe('VisaPanel.load (relance 1) — l’encart se charge sans le nombre, le nombre à part', () => {
  const versions = [{ id: 'v1', version: 1, fileName: 'PV.docx', intact: true }, { id: 'v2', version: 2, fileName: 'PV.docx', intact: true }, { id: 'v3', version: 3, fileName: 'PV.pdf', intact: true }];
  const list = { documentId: 'd1', team: false, circuits: [{ version: 1 }, { version: 3 }] };
  const MARK = '[Valeur absente : À rédiger — contexte]';
  const doc = (n: number) => ({ editable: true, blocks: Array.from({ length: n }, () => ({ kind: 'text', text: MARK, links: [{ key: 'k', text: MARK, missing: true }], spans: [] })) });

  it('loadVisaPanel : circuits, versions et droit ; aucune lecture en blocs', async () => {
    mocks.permissionFor.mockResolvedValue('yes');
    mocks.callIfAllowed.mockImplementation(async (m: string) => (m === 'docReview.list' ? list : m === 'documents.get' ? { versions, currentVersion: 2 } : null));
    const loaded = await loadVisaPanel('p1', 'd1');
    expect(mocks.callIfAllowed.mock.calls.map((c) => c[0])).toEqual(['docReview.list', 'documents.get']);
    expect(loaded).toMatchObject({ list, currentVersion: 2, canWrite: true, versions: [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }, { id: 'v3', version: 3 }] });
  });

  it('loadVisaSections : version courante et versions à circuit (DOCX seulement) ; une version en panne n’est pas dite', async () => {
    mocks.permissionFor.mockResolvedValue('yes');
    mocks.callIfAllowed.mockImplementation(async (m: string, p: { versionId?: string }) => {
      if (m === 'docReview.list') return list;
      if (m === 'documents.get') return { versions, currentVersion: 2 };
      if (p.versionId === 'v1') throw new Error('Le fichier de la version 1 a été altéré sur le disque.');
      return doc(p.versionId === 'v2' ? 11 : 13);
    });
    const loaded = await loadVisaPanel('p1', 'd1');
    mocks.callIfAllowed.mockClear();
    const sections = await loadVisaSections('p1', 'd1', loaded);
    // v3 n'est pas un DOCX : aucun appel ; v1 en panne : absente (jamais 0).
    expect(mocks.callIfAllowed.mock.calls.map((c) => c[1].versionId).sort()).toEqual(['v1', 'v2']);
    expect(sections).toEqual(new Map([[2, 11]]));
  });

  it('accès limité : visas non lus (list null) ou versions non lues — aucune lecture du nombre', async () => {
    mocks.callIfAllowed.mockResolvedValue(null);
    const loaded = await loadVisaPanel('p1', 'd1');
    expect(loaded).toEqual({ list: null, versions: null, currentVersion: null, canWrite: false, files: null });
    mocks.callIfAllowed.mockClear();
    expect(await loadVisaSections('p1', 'd1', loaded)).toEqual(new Map());
    expect(await loadVisaSections('p1', 'd1', { ...loaded, list: list as Souple, files: null })).toEqual(new Map());
    expect(mocks.callIfAllowed).not.toHaveBeenCalled();
  });
});
