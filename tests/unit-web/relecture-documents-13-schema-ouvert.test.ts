/** Relecture, documents-13 : la page d'un schéma mène à « Schémas » et ne propose aucun geste impossible. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';

const shown = vi.hoisted(() => ({ detail: null as unknown }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: (method: string) => Object.assign(new Promise(() => undefined), { method }) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  // Seule la lecture du document est servie ; le reste de la page attend.
  useQuery: (read: () => { method?: string }) => ({ data: read()?.method === 'documents.get' ? shown.detail : undefined, error: null, failed: false, loading: false, reload: () => undefined }),
}));

const version = (n: number, fileName: string) => ({ id: `v${n}`, version: n, source: 'imported', fileName, size: 10, intact: true, createdAt: '2026-12-01T10:00:00.000Z', createdBy: 'Alex', stateAtCreation: null, report: null, note: null });
async function page(fileName: string, more: Partial<DocumentDetail> = {}, initialVersionId?: string): Promise<string> {
  const { DocumentView } = await import('../../src/renderer/features/documents/DocumentView');
  const { ToastProvider } = await import('../../src/renderer/components/toast');
  shown.detail = {
    item: { id: 'd1', projectId: 'p1', typeKey: 'note', ref: 'N-1', title: 'Carte', state: null, deletedAt: null, fields: {} }, typeLabel: 'Note', currentVersion: 2, workingCopy: 'unchanged', archived: false, lastValidatedVersion: null, awaitingReview: false,
    versions: [version(1, `v1-${fileName}`), version(2, `v2-${fileName}`)], ...more,
  };
  const ctx = { project: { id: 'p1', status: 'active' }, method: { name: 'M', definition: { objectTypes: [], workflows: [], phases: [] } }, openItem: () => undefined, showTab: () => undefined };
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(DocumentView, { documentId: 'd1', ctx: ctx as never, ...(initialVersionId ? { initialVersionId } : {}) })));
}
const buttons = (html: string) => [...html.matchAll(/<button[^>]*class="([^"]*)"[^>]*>(.*?)<\/button>/g)].map((m) => ({ primary: m[1]!.includes('btn-primary'), text: m[2]!.replace(/<[^>]*>/g, '') }));
/** Boutons principaux de l'en-tête du document. */
const primary = (html: string) => buttons(html.slice(0, html.indexOf('</header>'))).filter((b) => b.primary).map((b) => b.text);

describe('schéma ouvert dans « Documents »', () => {
  it('« Ouvrir dans Schémas » est le seul bouton principal ; aucun geste impossible ; une phrase dit où aller', async () => {
    const html = await page('carte.posschema', { apart: [{ versionId: 'v1', version: 1, createdBy: 'Sam', common: null }] as never });
    expect(primary(html)).toEqual(['Ouvrir dans Schémas']);
    const texts = buttons(html).map((b) => b.text);
    for (const absent of ['Voir dans l’application', 'Voir', 'Consulter', 'Consulter la version 1', 'Aperçu du texte', 'Aperçu fidèle (PDF)', 'Exporter en PDF…']) expect(texts).not.toContain(absent);
    expect(html).not.toContain('pas pris en charge');
    expect(html).toContain('dans la rubrique « Schémas »');
    // Les gestes qui marchent restent.
    expect(texts).toEqual(expect.arrayContaining(['Afficher dans le dossier', 'Fiche et statut', 'Garder la version 2']));
    expect(texts.filter((t) => t.startsWith('Exporter une copie'))).toHaveLength(2);
  });

  it('schéma trouvé par la recherche générale : la visionneuse, qui échouerait, ne s’ouvre pas', async () => {
    expect(await page('carte.posschema', {}, 'v1')).not.toContain('Visionneuse');
    expect(await page('note.pdf', {}, 'v1')).toContain('Visionneuse — Carte, version 1');
  });

  it('un autre document garde ses gestes', async () => {
    const html = await page('note.docx');
    expect(primary(html)).toEqual(['Ouvrir pour modifier']);
    expect(buttons(html).map((b) => b.text)).toEqual(expect.arrayContaining(['Voir dans l’application', 'Voir', 'Consulter', 'Aperçu du texte', 'Exporter en PDF…']));
    expect(html).not.toContain('Ouvrir dans Schémas');
  });
});
