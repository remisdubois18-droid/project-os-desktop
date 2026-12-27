/**
 * G-documents-1 (relecture de la version 2) : un modèle de compte rendu propose les champs et les sections d'une réunion d'exemple, que la
 * liste des données ne pouvait jamais montrer faute de réunion.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';
import { minutesSourceCatalog } from '../../src/core/documents/minutes-sources';

const asked = vi.hoisted(() => ({ calls: [] as [string, unknown][], answers: {} as Record<string, unknown> }));
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<object>()),
  call: (method: string, params: unknown) => {
    asked.calls.push([method, params]);
    return Promise.resolve(asked.answers[method]);
  },
}));
vi.mock('../../src/renderer/api/hooks', async (original) => ({
  ...(await original<object>()),
  // Lecture rendue tout de suite, d'après la première méthode appelée.
  useQuery: (fn: () => Promise<unknown>) => {
    const before = asked.calls.length;
    void fn();
    const method = asked.calls[before]?.[0];
    return { data: method === 'projects.list' ? { rows: asked.answers['meetings.list'], failed: 0, map: () => [] } : method ? asked.answers[method] : undefined, error: null, loading: false, reload: () => undefined };
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ExampleMeeting, minutesSources, TemplateView } = await import('../../src/renderer/features/documents/TemplateView');

const meeting = (id: string, ref: string, title: string, minutesVersion: number | null) => ({ item: { id, ref, title }, projectName: 'Refonte', minutesVersion });
const fields = [{ key: 'lieu', label: 'Lieu', type: 'text' }] as FieldDef[];
const template = (methodKey: string | null, status = 'draft') => ({
  id: 't1', name: 'CR Maison', description: '', methodKey, typeKey: methodKey ? 'note' : null, methodName: methodKey, typeLabel: null, origin: 'imported', originRef: null, scope: 'private', catalogNotices: [],
  format: 'docx', archived: false, publishedVersion: null, draftVersion: 1, updatedAt: '2026-12-24T10:00:00.000Z', deliverables: [],
  versions: [{
    id: 'v1', version: 1, status, fileName: 'CR.docx', absolutePath: '/x', size: 1, sha256: 'x', importedAt: '2026-12-24T10:00:00.000Z', importedBy: 'Inès', publishedAt: null, publishedBy: null, note: null,
    slots: [{ slot: 'faits', kind: 'scalar', columns: [], occurrences: 1 }], problems: [], notices: [], validatedMethodVersion: null, intact: true,
    bindings: [{ slot: 'faits', kind: 'scalar', source: 'cr.section.faits', label: 'Compte rendu — Section « Faits »' }],
  }],
});
const screen = (t: unknown) => {
  asked.calls.length = 0;
  asked.answers = {
    'documents.getTemplate': t,
    'projects.list': [], 'methods.list': [],
    'documents.sources': { methodKey: '', methodVersion: '', typeKey: '', ...minutesSourceCatalog() },
    'documents.validateBindings': { valid: true, methodVersion: '', issues: [] },
    'meetings.list': [meeting('m1', 'R-1', 'Comité de lancement', 1), meeting('m2', 'R-2', 'Point du lundi', null)],
  };
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(TemplateView, { templateId: 't1' })));
};

describe('G-documents-1 : réunion d’exemple d’un modèle de compte rendu', () => {
  it('l’écran la propose, avec ou sans compte rendu publié ; l’aperçu garde les seuls comptes rendus publiés', () => {
    const html = screen(template(null));
    const example = html.slice(html.indexOf('data-example-meeting'), html.indexOf('documents-bindings-v1'));
    expect(example).toContain('Réunion d’exemple');
    expect(example).toContain('R-1 — Comité de lancement (Refonte)');
    expect(example).toContain('R-2 — Point du lundi (Refonte)');
    const start = html.indexOf('Réunion de l’aperçu');
    const preview = html.slice(start, html.indexOf('</select>', start));
    expect(preview).toContain('R-1');
    expect(preview).not.toContain('R-2');
    // Une section déjà reliée garde son nom, jamais dite « introuvable dans la méthode » : ce modèle n'a pas de méthode.
    expect(html).toContain('Compte rendu — Section « Faits »');
    expect(html).not.toContain('introuvable dans la méthode');
  });

  it('jamais sur un modèle rattaché à une méthode, ni sur une version publiée', () => {
    expect(screen(template('simple'))).not.toContain('data-example-meeting');
    expect(screen(template(null, 'published'))).not.toContain('data-example-meeting');
  });

  it('la réunion choisie est demandée au serveur, dont la liste donne alors ses champs et ses sections', async () => {
    asked.calls.length = 0;
    await minutesSources('m1');
    await minutesSources('');
    expect(asked.calls).toEqual([['documents.sources', { usage: 'minutes', meetingId: 'm1' }], ['documents.sources', { usage: 'minutes' }]]);
    const labels = minutesSourceCatalog({ fields, sections: [{ key: 'faits', title: 'Faits' }] }).scalars.map((s) => s.label);
    expect(labels).toEqual(expect.arrayContaining(['Réunion — Lieu', 'Compte rendu — Section « Faits »']));
  });

  it('aucune réunion, ou projets non lus : dit', () => {
    const html = (rows: never[], failed: number) => renderToStaticMarkup(createElement(ExampleMeeting, { value: '', onChange: () => undefined, meetings: { rows, failed }, loading: false }));
    expect(html([], 0)).toContain('Aucune réunion pour l’instant');
    expect(html([], 2)).toContain('Réunions non lues dans 2 projets');
  });
});
