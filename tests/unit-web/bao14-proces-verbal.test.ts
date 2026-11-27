/**
 * BAO-14 étape 4 — fenêtre de génération ouverte avec une restriction des listes (`GenerateDialog`, prop facultative
 * `restrictLists` et ses phrases). Rendu statique (les effets ne s'exécutent pas) et garde de la source de l'appel ;
 * le serveur est prouvé par `tests/integration/bao14-proces-verbal.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import dialogSource from '../../src/renderer/features/documents/GenerateDialog.tsx?raw';
import { methodePV } from '../fixtures/bao14/methode';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: () => new Promise(() => undefined),
}));

const { GenerateDialog } = await import('../../src/renderer/features/documents/GenerateDialog');
const { ToastProvider } = await import('../../src/renderer/components/toast');

const def = methodePV();
const ctx = {
  project: { id: 'p1', name: 'Projet', methodKey: def.key, methodVersion: def.version, status: 'active' } as Project,
  method: { key: def.key, version: def.version, definition: def } as unknown as MethodVersionRecord,
  items: [],
  moduleData: {},
  openItem: () => undefined,
  createItem: () => undefined,
  showTab: () => undefined,
  showView: () => undefined,
};
const NOTE = 'Listes limitées à la campagne « CP-1 — Campagne 1 ».';
const render = (extra: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(ToastProvider, null, createElement(GenerateDialog, { ctx, onClose: () => undefined, onDone: () => undefined, restrictLists: [{ typeKey: 'execution', itemIds: ['e1'] }], restrictNotes: [NOTE], ...extra })),
  );

describe('fenêtre de génération restreinte', () => {
  it('nouveau document : la phrase de la restriction est dite sous le modèle', () => {
    const html = render({});
    expect(html).toContain('data-generate-restriction');
    expect(html).toContain('CP-1 — Campagne 1');
  });

  it('régénération (documentId) : aucune restriction envoyée ni dite', () => {
    expect(render({ documentId: 'd1' })).not.toContain('data-generate-restriction');
  });

  it('sans la prop : aucune phrase (fenêtre d’avant)', () => {
    expect(render({ restrictLists: undefined, restrictNotes: undefined })).not.toContain('data-generate-restriction');
  });

  it('source : la restriction part seulement sans documentId ; reprise « aucune » par défaut ; aucune valeur préremplie par la restriction', () => {
    expect(dialogSource).toContain('const restriction = !documentId && restrictLists ? restrictLists : undefined;');
    expect(dialogSource).toContain('...(restriction ? { restrictLists: restriction } : {}),');
    expect(dialogSource).toContain("useState<ReuseMode>('none')");
    // La restriction ne touche ni les valeurs du formulaire ni la reprise.
    const uses = dialogSource.split('\n').filter((l) => /\brestriction\b/.test(l));
    expect(uses.every((l) => !/setValues|setChecked|setReuseMode|carryOver:/.test(l))).toBe(true);
  });
});
