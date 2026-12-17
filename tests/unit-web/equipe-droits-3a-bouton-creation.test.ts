/**
 * EQUIPE-DROITS, étape 3a, point 3 (inventaire n° 27, première moitié ; UC-36, UC-08) : sur la page d'un projet, « + <type> » et
 * « Autre… ▾ » ne sont montrés que si `decisionFor('items.create', …)` est « oui » ou « selon l'élément » ; à « non », une note
 * les remplace ; à « selon l'élément », le bouton reste et une note dit que l'enregistrement peut être refusé, sans nom de
 * méthode ; droit pas encore lu : rien. Rendu statique, `useQuery` simulé (décision donnée). Parcours réel en espace d'équipe :
 * `tests/e2e/equipe-droits-3a-droits-ecran.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import pageSource from '../../src/renderer/features/projects/ProjectPage.tsx?raw';

let decision: { permission: 'yes' | 'no' | 'partial'; account: string } | undefined;
let read: { deps: unknown[]; fetcher: string } | undefined;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown, deps: unknown[]) => {
    read = { deps, fetcher: String(fetcher) };
    return { data: decision, error: null, loading: decision === undefined, reload: () => undefined };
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
  it('« oui » : bouton et menu, aucune note', () => {
    decision = { permission: 'yes', account: 'A' };
    const html = render();
    expect(html).toContain('>+ Action<');
    expect(html).toContain('créer un autre type d’élément');
    expect(html).not.toContain('data-create-right-note');
    expect(html).not.toContain('data-create-right="no"');
  });

  it('« non » (lecteur) : ni bouton ni menu, une note (b3)', () => {
    decision = { permission: 'no', account: 'A' };
    const html = render();
    expect(html).not.toContain('Action');
    expect(html).not.toContain('créer un autre type d’élément');
    expect(html).toContain('data-create-right="no"');
    expect(html).toContain('Votre compte ne peut pas créer d’élément dans ce projet.');
  });

  it('« selon l’élément » : le bouton reste ; la note le dit sans nom de méthode', () => {
    decision = { permission: 'partial', account: 'A' };
    const html = render();
    expect(html).toContain('>+ Action<');
    const note = html.slice(html.indexOf('data-create-right-note="partial"'));
    expect(note).toContain('Vos droits de création dépendent du type d’élément : l’enregistrement peut être refusé.');
    expect(note.slice(0, note.indexOf('</p>'))).not.toMatch(/items\.|\(|accord/);
  });

  it('droit pas encore lu : rien n’est montré', () => {
    decision = undefined;
    expect(render()).toBe('');
  });

  it('le droit est lu par `decisionFor` pour le projet affiché ; la page l’emploie à la place de l’ancien bouton', () => {
    decision = { permission: 'yes', account: 'A' };
    render();
    expect(read?.fetcher).toMatch(/decisionFor\)?\(\s*["']items\.create["'],\s*projectId\)/);
    expect(read?.deps).toEqual(['p1']);
    expect(pageSource).toMatch(/projectWritable\(project\) && primaryType && <CreateItemGroup /);
    expect(pageSource.match(/\+ \{primaryType\.label\}/g)).toHaveLength(1);
  });
});
