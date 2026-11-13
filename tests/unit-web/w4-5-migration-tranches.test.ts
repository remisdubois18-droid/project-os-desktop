/**
 * W4-5 (demande W3-2-D3) : après l’annulation d’une migration, toutes les décisions sont hors vigueur : la fiche projet ne montre
 * plus le titre « Éléments tranchés aux changements de version » au-dessus d’une liste vide, mais garde « Voir toutes les décisions ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LeftBehindRecord } from '../../src/core/contracts/entities';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
vi.mock('../../src/renderer/api/client', () => ({ call: async () => ({}), toApiError: (e: unknown) => e }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ResolvedLeftBehind } = await import('../../src/renderer/features/projects/MigrationPanel');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const rec = (over: Partial<LeftBehindRecord>): LeftBehindRecord =>
  ({ id: 'r1', migrationId: 'm1', key: 'k1', kind: 'deliverable', label: 'Charte de projet', decision: 'not_applicable', version: '1.0.0', decidedBy: 'Camille', decidedAt: '2026-11-10T08:00:00.000Z', active: true, ...over }) as LeftBehindRecord;
const rendre = (resolutions: LeftBehindRecord[]) => renderToStaticMarkup(createElement(ResolvedLeftBehind, { resolutions, active: true, onReopen: () => undefined }));
const TITRE = 'Éléments tranchés aux changements de version';

describe('W4-5 : la section des éléments tranchés n’existe que si elle a du contenu', () => {
  it('aucune décision : rien', () => {
    expect(rendre([])).toBe('');
  });
  it('une décision en vigueur : titre, liste et « Repasser en « À compléter » »', () => {
    const t = plain(rendre([rec({})]));
    expect(t).toContain(TITRE);
    expect(t).toContain('Charte de projet');
    expect(t).toContain('Repasser en « À compléter »');
    expect(t).not.toContain('Voir toutes les décisions');
  });
  it('toutes hors vigueur (après annulation) : ni titre ni liste vide, mais « Voir toutes les décisions »', () => {
    const html = rendre([rec({ active: false })]);
    const t = plain(html);
    expect(t).not.toContain(TITRE);
    expect(html).not.toContain('<ul class="migration-history">');
    expect(t).toContain('Voir toutes les décisions, les premières comprises');
    expect(t).toContain('Charte de projet');
    expect(t).toContain('(plus en vigueur)');
  });
  it('mélange : titre, liste des décisions en vigueur et accès à toutes', () => {
    const t = plain(rendre([rec({ id: 'r1', active: false }), rec({ id: 'r2', decision: 'complete', label: 'Plan de projet' })]));
    expect(t).toContain(TITRE);
    expect(t).toContain('Voir toutes les décisions');
  });
});
