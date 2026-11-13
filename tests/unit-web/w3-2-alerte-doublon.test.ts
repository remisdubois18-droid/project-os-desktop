/**
 * W3-2 : une alerte « méthode à vérifier » (règle `method_check`) s’affichait « À vérifier À vérifier — … » (pastille de gravité,
 * puis nom de la règle, tous deux « À vérifier »), dans la fenêtre de publication et dans l’onglet Simulation.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SimulationFinding } from '../../src/core/studio/simulation';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { FindingsList } = await import('../../src/renderer/features/studio/SimulationPanel');

const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('W3-2 : pas de mot répété dans une alerte', () => {
  it('une alerte de la règle « method_check » ne répète pas « À vérifier »', () => {
    const f = { rule: 'method_check', severity: 'warning', path: 'phases[0]', message: 'L’étape « Demande » n’a aucun point de validation.' } as SimulationFinding;
    const t = texte(renderToStaticMarkup(createElement(FindingsList, { findings: [f] })));
    expect(t).toContain('L’étape « Demande » n’a aucun point de validation.');
    expect(t).not.toMatch(/À vérifier\s+À vérifier/);
  });
});
