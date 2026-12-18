/**
 * EQUIPE-DROITS, étape 3a, point 3 (inventaire n° 27, première moitié ; UC-36, UC-08) : sur la page d'un projet, « + <type> » et
 * « Autre… ▾ ». V1 locale sans comptes ni droits (D-428) : toujours montrés (projet modifiable), aucune lecture de droit.
 * Rendu statique, `useQuery` simulé.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import pageSource from '../../src/renderer/features/projects/ProjectPage.tsx?raw';

let read: { deps: unknown[]; fetcher: string } | undefined;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown, deps: unknown[]) => {
    read = { deps, fetcher: String(fetcher) };
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/features/projects/NewProjectWizard', () => ({ NewProjectWizard: () => null }));

const { CreateItemGroup } = await import('../../src/renderer/features/projects/ProjectPage');

const TYPES = [
  { key: 'action', label: 'Action' },
  { key: 'risque', label: 'Risque' },
];
const render = () => renderToStaticMarkup(createElement(CreateItemGroup, { projectId: 'p1', primaryType: TYPES[0]!, creatable: TYPES, onCreate: () => undefined }));

describe('bouton et menu de création selon le droit de créer (n° 27)', () => {
  it('bouton et menu, aucune note', () => {
    const html = render();
    expect(html).toContain('>+ Action<');
    expect(html).toContain('créer un autre type d’élément');
    expect(html).not.toContain('data-create-right-note');
    expect(html).not.toContain('data-create-right="no"');
  });

  it('aucun droit lu (V1 locale sans droits, D-428) ; la page l’emploie à la place de l’ancien bouton', () => {
    read = undefined;
    render();
    expect(read).toBeUndefined();
    expect(pageSource).toMatch(/projectWritable\(project\) && primaryType && <CreateItemGroup /);
    expect(pageSource.match(/\+ \{primaryType\.label\}/g)).toHaveLength(1);
  });
});
