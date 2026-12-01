/**
 * TABLEAU-BLANC TB-7 — passage dans l'éditeur des schémas (`DiagramEditor.tsx`, CH-287). Son refus du collage et du dépôt se
 * fait en capture, avant l'éditeur du tableau blanc. Une ligne en tête de `onPaste` et de `refuseDrop` : **dans un tableau
 * blanc**, un transfert d'un seul fichier n'est pas refusé ici (l'éditeur du tableau blanc juge ses octets). Partout ailleurs
 * — carte d'idées, procédure, HTML, adresse, plusieurs fichiers — le refus et ses phrases restent ceux d'avant.
 */
import { describe, expect, it, vi } from 'vitest';
import { whiteboardOutline } from '../../src/core/diagrams';
import { find, type FakeHooks, type ReactElement } from '../fixtures/tableau-blanc/crochets';
import { sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const { fake, client } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  client: { answer: (_method: string): unknown => undefined },
}));

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async (method: string) => client.answer(method) }));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({ ...(await orig<object>()), permissionFor: async () => 'yes' }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: () => undefined }));

const { DiagramEditor } = await import('../../src/renderer/features/diagrams/DiagramEditor');

const PASTE_REFUSED = 'Collage refusé : une image ou un fichier ne se colle pas dans un schéma. Saisissez du texte.';
const DROP_REFUSED = 'Dépôt refusé : un schéma ne reçoit ni image, ni fichier, ni contenu mis en forme.';
const DROP_SEVERAL = 'Dépôt refusé : un seul fichier à la fois.';
const ctx = { project: { id: 'p1', name: 'Projet', status: 'active' }, items: [], method: { definition: { objectTypes: [], views: [] } } } as never;
const props = { ctx, documentId: 'doc-1', onClose: () => undefined };
const render = (): ReactElement => {
  fake.on = true;
  fake.i = 0;
  try {
    return (DiagramEditor as unknown as (p: typeof props) => ReactElement)(props);
  } finally {
    fake.on = false;
  }
};

/** Ouvre l'éditeur des schémas sur un contenu : rendu, effets (lecture simulée), rendu. */
async function open(content: unknown): Promise<ReactElement> {
  fake.reset();
  client.answer = (method) => {
    if (method === 'documents.readDiagram') return { documentId: 'doc-1', versionId: 'v3', version: 3, latestVersion: 3, title: 'Schéma', content, outline: '' };
    throw new Error(`Appel inattendu : ${method}`);
  };
  render();
  for (const effect of fake.effects.splice(0)) effect();
  for (let k = 0; k < 20; k++) await Promise.resolve();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return render();
}

const file = { name: 'capture.png', type: 'image/png', size: 4 };
const item = { kind: 'file' };
const transfers = {
  oneFile: () => ({ types: ['Files'], files: [file], items: [item], getData: () => '', dropEffect: '' }),
  /** Au survol : un élément de sorte « fichier », aucun fichier lisible. */
  oneFileHover: () => ({ types: ['Files'], files: [], items: [item], getData: () => '', dropEffect: '' }),
  twoFiles: () => ({ types: ['Files'], files: [file, file], items: [item, item], getData: () => '', dropEffect: '' }),
  htmlWithFile: () => ({ types: ['text/html', 'Files'], files: [file], items: [{ kind: 'string' }, item], getData: () => '', dropEffect: '' }),
  html: () => ({ types: ['text/html', 'text/plain'], files: [], items: [{ kind: 'string' }], getData: () => '', dropEffect: '' }),
  address: () => ({ types: ['text/uri-list', 'text/plain'], files: [], items: [{ kind: 'string' }], getData: () => 'https://exemple.invalid/x.png', dropEffect: '' }),
};

/** Joue un geste sur l'élément racine et rend ce qui a été empêché, arrêté, et la phrase annoncée ensuite. */
function play(element: ReactElement, handler: 'onPasteCapture' | 'onDropCapture' | 'onDragOverCapture', data: { dropEffect: string }) {
  const seen = { prevented: false, stopped: false };
  const ev = { type: handler === 'onDropCapture' ? 'drop' : handler === 'onDragOverCapture' ? 'dragover' : 'paste', clipboardData: data, dataTransfer: data, target: { tagName: 'DIV' }, preventDefault: () => void (seen.prevented = true), stopPropagation: () => void (seen.stopped = true) };
  ((element.props as Record<string, (e: unknown) => void>)[handler]!)(ev);
  const again = render();
  const whiteboard = (again.props as Record<string, unknown>)['data-testid'] === 'diagram-whiteboard';
  const message = whiteboard ? messageOfWhiteboard(again) : (find(again, 'data-testid', 'diagram-announce').props.children as string);
  return { ...seen, message, dropEffect: data.dropEffect };
}
function messageOfWhiteboard(node: unknown): string {
  if (Array.isArray(node)) return node.map(messageOfWhiteboard).find((m) => m !== '') ?? '';
  if (!node || typeof node !== 'object' || !('props' in node)) return '';
  const p = (node as { props: Record<string, unknown> }).props;
  return p['opened'] !== undefined ? (p['message'] as string) : messageOfWhiteboard(p['children']);
}

describe('TB-7 — carte d’idées et procédure : refus inchangé, un seul fichier compris', () => {
  it.each([
    ['carte d’idées', sampleMindmap()],
    ['procédure', sampleProcedure()],
  ])('%s', async (_name, content) => {
    for (const make of [transfers.oneFile, transfers.twoFiles, transfers.htmlWithFile]) {
      const element = await open(content);
      expect((element.props as Record<string, unknown>)['data-testid']).toBe('diagram-editor');
      expect(play(element, 'onPasteCapture', make())).toMatchObject({ prevented: true, message: PASTE_REFUSED });
    }
    for (const make of [transfers.oneFile, transfers.twoFiles, transfers.html, transfers.address]) {
      const element = await open(content);
      expect(play(element, 'onDropCapture', make())).toMatchObject({ prevented: true, stopped: true, message: DROP_REFUSED });
      expect(play(await open(content), 'onDragOverCapture', make())).toMatchObject({ prevented: true, stopped: true, dropEffect: 'none' });
    }
    expect(play(await open(content), 'onDragOverCapture', transfers.oneFileHover())).toMatchObject({ prevented: true, dropEffect: 'none' });
  });
});

describe('TB-7 — tableau blanc : un seul fichier passe à son éditeur ; le reste est refusé comme avant', () => {
  const board = () => open(sampleWhiteboard());

  it('un seul fichier collé, déposé ou survolant : ni empêché, ni arrêté, aucune phrase ici', async () => {
    expect(whiteboardOutline(sampleWhiteboard())).not.toBe('');
    expect(play(await board(), 'onPasteCapture', transfers.oneFile())).toEqual({ prevented: false, stopped: false, message: '', dropEffect: '' });
    expect(play(await board(), 'onDropCapture', transfers.oneFile())).toEqual({ prevented: false, stopped: false, message: '', dropEffect: '' });
    expect(play(await board(), 'onDragOverCapture', transfers.oneFileHover())).toEqual({ prevented: false, stopped: false, message: '', dropEffect: '' });
  });

  it('plusieurs fichiers, fichier avec contenu mis en forme, HTML, adresse : refusés ; phrases d’avant, sauf plusieurs fichiers déposés', async () => {
    expect(play(await board(), 'onPasteCapture', transfers.twoFiles())).toMatchObject({ prevented: true, message: PASTE_REFUSED });
    expect(play(await board(), 'onPasteCapture', transfers.htmlWithFile())).toMatchObject({ prevented: true, message: PASTE_REFUSED });
    expect(play(await board(), 'onPasteCapture', transfers.html())).toMatchObject({ prevented: true, message: PASTE_REFUSED });
    for (const make of [transfers.htmlWithFile, transfers.html, transfers.address]) {
      expect(play(await board(), 'onDropCapture', make())).toMatchObject({ prevented: true, stopped: true, message: DROP_REFUSED });
      expect(play(await board(), 'onDragOverCapture', make())).toMatchObject({ prevented: true, stopped: true, dropEffect: 'none' });
    }
  });

  // Relance 1 (m6) : attente changée. Avant : plusieurs fichiers déposés sur un tableau blanc disaient « Dépôt refusé : un
  // schéma ne reçoit ni image, ni fichier, ni contenu mis en forme. », phrase inexacte (un tableau blanc reçoit une image).
  it('plusieurs fichiers déposés sur un tableau blanc : toujours refusés, phrase propre au tableau blanc', async () => {
    expect(play(await board(), 'onDropCapture', transfers.twoFiles())).toEqual({ prevented: true, stopped: true, message: DROP_SEVERAL, dropEffect: '' });
    expect(play(await board(), 'onDragOverCapture', transfers.twoFiles())).toMatchObject({ prevented: true, stopped: true, dropEffect: 'none' });
    // Trois fichiers, sans la liste `items` : même phrase.
    expect(play(await board(), 'onDropCapture', { types: ['Files'], files: [file, file, file], getData: () => '', dropEffect: '' } as never)).toMatchObject({ prevented: true, stopped: true, message: DROP_SEVERAL });
    // Plusieurs fichiers **avec** un contenu mis en forme ou une adresse : la phrase d'avant (seul « plusieurs fichiers » change).
    const twoFilesWith = (type: string) => ({ ...transfers.twoFiles(), types: [type, 'Files'] });
    expect(play(await board(), 'onDropCapture', twoFilesWith('text/html'))).toMatchObject({ prevented: true, message: DROP_REFUSED });
    expect(play(await board(), 'onDropCapture', twoFilesWith('text/uri-list'))).toMatchObject({ prevented: true, message: DROP_REFUSED });
    // Carte d'idées et procédure : plusieurs fichiers déposés gardent la phrase des schémas.
    for (const content of [sampleMindmap(), sampleProcedure()]) expect(play(await open(content), 'onDropCapture', transfers.twoFiles())).toMatchObject({ prevented: true, stopped: true, message: DROP_REFUSED });
  });
});
