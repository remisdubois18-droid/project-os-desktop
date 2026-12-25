/**
 * La version d'un collègue arrive pendant qu'une page est ouverte en écriture (D-538) : l'éditeur ne se ferme pas, le texte reste celui que
 * la personne avait ouvert, et ce qu'il enregistre désigne les versions qu'il a lues. Composants réels, joués par le petit moteur de crochets.
 */
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NativeBlock, NativeDocument } from '../../src/core/contracts/api/documents';
import type { DraftBlock } from '../../src/core/documents/native-draft';
import { elements, find, flush, has, renderWith } from '../fixtures/tableau-blanc/crochets';

const S = await vi.hoisted(async () => {
  const { makeFakeHooks } = await import('../fixtures/tableau-blanc/crochets');
  return { fake: makeFakeHooks(), data: undefined as unknown, error: null as { message: string } | null, calls: [] as { method: string; params: Record<string, unknown> }[], answer: (() => undefined) as (method: string, params: Record<string, unknown>) => unknown };
});
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = (name: 'useState' | 'useRef' | 'useMemo' | 'useEffect') => ((...args: unknown[]) => ((S.fake.on ? S.fake[name] : real[name]) as (...a: unknown[]) => unknown)(...args)) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect') };
});
vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: S.data, error: S.error, loading: false, failed: S.error !== null, reload: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: Record<string, unknown>) => {
    S.calls.push({ method, params });
    return S.answer(method, params);
  },
}));
vi.mock('../../src/renderer/components/use-runner', () => ({
  useRunner: () => ({ busy: false, error: null, run: async (f: () => Promise<unknown>, _done?: unknown, failed?: (e: unknown) => void) => f().catch((e: unknown) => void failed?.(e)) }),
}));
// « Ouvert par » a sa propre lecture : personne d'autre n'a le document ouvert ici.
vi.mock('../../src/renderer/features/documents/opened-documents', () => ({ useOpenedDocuments: () => new Map() }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: () => undefined }));

const { DocumentView } = await import('../../src/renderer/features/documents/DocumentView');
const { NativeEditor } = await import('../../src/renderer/features/documents/NativeEditor');
const { NativeMergePanel } = await import('../../src/renderer/features/documents/NativeMergePanel');
const { PageEditor } = await import('../../src/renderer/components/rich-editor/page/PageEditor');
const { ErrorBanner } = await import('../../src/renderer/components/ui');
// Après les écrans, qui écoutent un vrai navigateur dès leur chargement.
vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => undefined, removeEventListener: () => undefined });
vi.stubGlobal('document', { activeElement: null });
vi.stubGlobal('HTMLElement', class {});

beforeEach(() => {
  S.fake.reset();
  Object.assign(S, { data: undefined, error: null, calls: [], answer: () => undefined });
});
const de = (arbre: unknown, type: unknown) => elements(arbre).filter((e) => e.type === type);
const encarts = (arbre: unknown) => de(arbre, ErrorBanner).filter((e) => e.props.error);

describe('la fiche du document garde son éditeur ouvert', () => {
  const version = (n: number, plus: object = {}) => ({ id: `v${n}`, version: n, source: 'imported', fileName: `v${n}-Page.docx`, sha256: 'a'.repeat(64), report: null, note: null, createdAt: '2026-12-24T10:00:00.000Z', createdBy: 'Ana', intact: true, ...plus });
  const enChemin = version(2, { intact: false, awaited: 'coming' });
  const lue = (...versions: { version: number }[]) =>
    void (S.data = { item: { id: 'd', ref: 'DOC-1', title: 'Page', typeKey: 'document', state: 'draft', projectId: 'p', deletedAt: null, fields: {} }, typeLabel: 'Document', currentVersion: versions.at(-1)!.version, archived: false, workingCopy: 'unchanged', versions, lastValidatedVersion: null });
  const ctx = { project: { id: 'p', status: 'active' }, method: { name: 'M', definition: { objectTypes: [{ key: 'document', traits: ['document'], fields: [] }], workflows: [] } }, openItem: () => undefined, showTab: () => undefined };
  const rendu = (plus: object = {}) => renderWith(S.fake, DocumentView as (p: object) => unknown, { documentId: 'd', ctx, ...plus });

  it('ouvert d’office : la version d’un collègue arrive avant son fichier, puis une relecture échoue', () => {
    const page = { openNative: true, startInEdit: true };
    lue(version(1));
    const [avant] = de(rendu(page), NativeEditor);
    expect(avant).toBeDefined();
    lue(version(1), enChemin);
    const [apres] = de(rendu(page), NativeEditor);
    expect(apres && [apres.type, (apres as ReactElement).key]).toEqual([NativeEditor, (avant as ReactElement).key]);
    S.error = { message: 'Lecture impossible' };
    const enEchec = rendu(page);
    expect([de(enEchec, NativeEditor).length, encarts(enEchec).length]).toEqual([1, 1]);
  });

  it('ouvert à la main : de même', async () => {
    lue(version(1));
    (find(rendu(), 'data-testid', 'document-native').props.onClick as () => void)();
    await new Promise((fait) => setTimeout(fait, 0));
    expect(de(rendu(), NativeEditor)).toHaveLength(1);
    lue(version(1), enChemin);
    expect(de(rendu(), NativeEditor)).toHaveLength(1);
    S.error = { message: 'Lecture impossible' };
    expect(de(rendu(), NativeEditor)).toHaveLength(1);
  });

  it('un fichier qui n’était pas là à la première lecture ne s’ouvre pas tout seul ensuite : le bouton le propose', () => {
    lue(enChemin);
    expect(de(rendu({ openNative: true }), NativeEditor)).toHaveLength(0);
    lue(version(2));
    const arrive = rendu({ openNative: true });
    expect([de(arrive, NativeEditor).length, has(arrive, 'data-testid', 'document-native')]).toEqual([0, true]);
  });

  it('sans éditeur ouvert, une lecture en échec se montre seule', () => {
    lue(version(1));
    rendu();
    S.error = { message: 'Lecture impossible' };
    expect((rendu() as ReactElement).type).toBe(ErrorBanner);
  });
});

describe('l’éditeur garde le texte ouvert et désigne les versions lues', () => {
  const para = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: [{ kind: 'text', text }] });
  const doc = (versionId: string, version: number, latest: [string, number], textes: string[]): NativeDocument => ({ documentId: 'd', versionId, version, latestVersionId: latest[0], latestVersion: latest[1], fileName: 'Page.docx', title: 'Page', editable: true, refusal: null, blocks: textes.map(para) });
  const commune = doc('base', 1, ['ana', 3], ['Départ']);
  const dAna = doc('ana', 3, ['ana', 3], ['Départ', 'Paragraphe d’Ana']);
  const props = { documentId: 'd', projectId: 'p', title: 'Page', writable: true, onClose: () => undefined, onOpenExternal: () => undefined };
  const attendre = () => new Promise((fait) => setTimeout(fait, 0));

  /** Bo a ouvert sa version, écrit, et celle d'Ana est arrivée. */
  async function ouvre() {
    S.data = doc('bo', 2, ['bo', 2], ['Départ', 'Paragraphe de Bo']);
    const enveloppe = renderWith(S.fake, NativeEditor as (p: object) => unknown, props);
    const corps = elements(enveloppe).find((e) => typeof e.type === 'function' && 'cameFromSave' in e.props)!;
    S.fake.reset();
    const rendu = (lu: NativeDocument) => {
      const arbre = renderWith(S.fake, corps.type as (p: object) => unknown, { ...corps.props, doc: lu });
      flush(S.fake);
      return arbre;
    };
    const mien = S.data as NativeDocument;
    (find(rendu(mien), 'data-testid', 'native-start').props.onClick as () => void)();
    const [page] = de(rendu(mien), PageEditor);
    const brouillon = page!.props.draft as DraftBlock[];
    (page!.props.onChange as (d: DraftBlock[]) => void)([...brouillon, { key: 'n', from: null, dirty: true, block: para('Suite') }]);
    const relu = doc('bo', 2, ['ana', 3], ['Départ', 'Paragraphe de Bo']);
    return { rendu: () => rendu(relu), textes: () => (de(rendu(relu), PageEditor)[0]!.props.draft as DraftBlock[]).map((b) => 'text' in b.block && b.block.text) };
  }
  const enregistrements = () => S.calls.filter((c) => c.method === 'documents.saveNativeVersion').map((c) => c.params);

  it('une relecture en échec se dit au-dessus de l’éditeur, qui reste', () => {
    S.data = doc('bo', 2, ['bo', 2], ['Départ']);
    const avant = elements(renderWith(S.fake, NativeEditor as (p: object) => unknown, props));
    S.error = { message: 'Lecture impossible' };
    const enEchec = renderWith(S.fake, NativeEditor as (p: object) => unknown, props);
    expect(elements(enEchec).map((e) => [e.type, (e as ReactElement).key])).toEqual(avant.map((e) => [e.type, (e as ReactElement).key]));
    expect(encarts(enEchec)).toHaveLength(1);
  });

  it('refus, puis reprise : la demande part de la version que Bo avait ouverte, après celle que le refus nomme', async () => {
    const { rendu, textes } = await ouvre();
    S.answer = () => Promise.reject(Object.assign(new Error('La version 3 est plus récente.'), { code: 'CONFLICT', details: { baseVersion: 2, latestVersion: 3, latestVersionId: 'ana' } }));
    (find(rendu(), 'data-testid', 'native-save').props.onClick as () => void)();
    await attendre();
    expect(enregistrements()).toMatchObject([{ baseVersion: 2, baseVersionId: 'bo', sourceVersionId: 'bo' }]);
    expect(textes()).toEqual(['Départ', 'Paragraphe de Bo', 'Suite']);
    const refus = find(rendu(), 'data-native-conflict', 3);
    const boutons = elements(refus).filter((e) => typeof e.props.onClick === 'function');
    S.answer = () => dAna;
    (boutons[0]!.props.onClick as () => void)();
    await attendre();
    expect(S.calls.at(-1)).toEqual({ method: 'documents.readNative', params: { documentId: 'd', versionId: 'ana' } });
    S.answer = () => ({ currentVersion: 4, versions: [{ id: 'suite' }] });
    (boutons[2]!.props.onClick as () => void)();
    await attendre();
    expect(enregistrements()[1]).toMatchObject({ baseVersion: 3, baseVersionId: 'ana', sourceVersion: 2, sourceVersionId: 'bo', blocks: [{ kind: 'keep', from: 0 }, { kind: 'keep', from: 1 }, { kind: 'text', text: 'Suite' }] });
  });

  it('« Comparer et fusionner » part de la version commune : le paragraphe de Bo est le sien, pas un retrait d’Ana', async () => {
    const { rendu } = await ouvre();
    S.answer = () => Promise.reject(Object.assign(new Error('refus'), { code: 'CONFLICT', details: { latestVersion: 3, latestVersionId: 'ana' } }));
    (find(rendu(), 'data-testid', 'native-save').props.onClick as () => void)();
    await attendre();
    S.answer = (_method, params) => (params.commonWith ? commune : dAna);
    (find(rendu(), 'data-testid', 'native-merge-open').props.onClick as () => void)();
    await attendre();
    expect(S.calls.slice(-2).map((c) => c.params)).toEqual([{ documentId: 'd' }, { documentId: 'd', versionId: 'ana', commonWith: 'bo' }]);
    const [fusion] = de(rendu(), NativeMergePanel);
    expect(fusion!.props).toMatchObject({ base: commune, draftFrom: { versionId: 'bo' }, theirs: dAna, mine: [{ from: 0 }, { from: null, block: { text: 'Paragraphe de Bo' } }, { from: null, block: { text: 'Suite' } }] });
  });
});
