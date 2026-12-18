/**
 * CORR-UC07-REFERENCE : un champ « Référence à un élément » de la fiche projet (UC-07) propose les éléments du projet
 * du type visé dans la fiche d'un projet existant ; à la création, il est expliqué (le projet n'a encore aucun élément)
 * au lieu d'un menu vide. Rendu statique, sans import de `src/backend/`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  ApiError: class extends Error {},
  toApiError: (e: unknown) => e,
  call: () => Promise.reject(new Error('appel inattendu')),
}));

const { projectReferenceOptions, ProjectSheet } = await import('../../src/renderer/features/projects/ProjectSheet');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { WizardProjectField } = await import('../../src/renderer/features/projects/NewProjectWizard');

const ref = (required: boolean): FieldDef => ({ key: 'lien', label: 'Risque lié', type: 'reference', refType: 'risk', required }) as FieldDef;
const items = [
  { id: 'i1', typeKey: 'risk', ref: 'R-1', title: 'Retard fournisseur' },
  { id: 'i2', typeKey: 'task', ref: 'T-1', title: 'Autre type' },
] as never[];

describe('fiche d’un projet existant', () => {
  it('propose les éléments du type visé, libellé « référence — titre »', () => {
    expect(projectReferenceOptions(items, 'risk')).toEqual([{ id: 'i1', label: 'R-1 — Retard fournisseur' }]);
    expect(projectReferenceOptions(items, undefined)).toEqual([]);
  });

  it('la fiche rend ces choix dans le menu du champ', () => {
    const method = { name: 'M', definition: { projectFields: [ref(false)], projectForm: undefined } } as never;
    const project = { id: 'p', rev: 1, name: 'P', code: null, description: '', fields: {}, status: 'active', methodVersion: '1.0.0', createdBy: 'x', createdAt: '2026-01-01T00:00:00Z' } as never;
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ProjectSheet, { project, method, ctx: { items, project: { project } } as never })));
    expect(html).toContain('R-1 — Retard fournisseur');
    expect(html).not.toContain('R-1 — Retard fournisseur</option><option value="i2"');
    expect(html).not.toContain('Autre type');
  });
});

describe('assistant « Nouveau projet »', () => {
  const render = (def: FieldDef) => renderToStaticMarkup(createElement(WizardProjectField, { def, value: undefined, onChange: () => {} }));

  it('facultatif : explication au lieu d’un menu vide', () => {
    const html = render(ref(false));
    expect(html).toContain('À renseigner après la création, dans la fiche du projet');
    expect(html).not.toContain('<select');
  });

  it('obligatoire : dit clairement que la création est impossible tant que la méthode l’exige', () => {
    const html = render(ref(true));
    expect(html).toContain('À renseigner après la création, dans la fiche du projet');
    expect(html).toContain('obligatoire dans cette méthode');
    expect(html).not.toContain('<select');
  });

  it('les autres types de champs restent saisissables', () => {
    expect(render({ key: 'obj', label: 'Objectif', type: 'text' } as FieldDef)).toContain('<input');
  });
});
