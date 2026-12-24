/**
 * Mandat D-288, tranche v4-suites — écrans, rendu réel (`renderToStaticMarkup`), appels simulés.
 *
 * - C (doc-b3, j2b P3) : dans l'éditeur Word de Project OS, une section « à rédiger » (marqueur reconnu par `sectionsToWrite` de
 *   `sources.ts`) est dite « Paragraphe N (à rédiger) », sans le badge « reliée à la donnée » ; une autre valeur reliée (présente
 *   ou absente) garde « (valeur reliée) » et son badge ; l'enregistrement d'un bloc est inchangé.
 * - D (j3b, CH-12) : essais dans `mandat-j3b-demande-decision.test.ts` (fichier attribué à la partie D).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { NativeBlock, NativeDocument } from '../../src/core/contracts/api/documents';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));

const { draftEdit, initialDraft } = await import('../../src/core/documents/native-draft');
const { PageWidget } = await import('../../src/renderer/features/documents/PageWidget');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

/** Blocs tels que `documents.readNative` les rend pour une note de cadrage générée (doc-b3) : extrait. */
const SECTION = '[Valeur absente : À rédiger — Contexte et enjeux]';
const blocks: NativeBlock[] = [
  { kind: 'heading', text: 'Contexte et enjeux', links: [] },
  { kind: 'text', text: SECTION, links: [{ key: 'contexte', text: SECTION, missing: true }], spans: [{ kind: 'text', text: SECTION }] },
  { kind: 'text', text: 'Projet porté par Claire', links: [{ key: 'chef', text: 'Claire', missing: false }], spans: [{ kind: 'text', text: 'Projet porté par Claire' }] },
  { kind: 'text', text: '[Valeur absente : Budget prévisionnel]', links: [{ key: 'budget', text: '[Valeur absente : Budget prévisionnel]', missing: true }], spans: [{ kind: 'text', text: '[Valeur absente : Budget prévisionnel]' }] },
  { kind: 'text', text: '[Valeur absente : À rédiger dans le document]', links: [{ key: 'risques', text: '[Valeur absente : À rédiger dans le document]', missing: true }], spans: [{ kind: 'text', text: '[Valeur absente : À rédiger dans le document]' }] },
];
const doc: NativeDocument = { documentId: 'd1', versionId: 'v1', version: 1, latestVersion: 1, latestVersionId: 'v1', fileName: 'Note de cadrage.docx', title: 'Note de cadrage', editable: true, refusal: null, blocks };
const noop = () => undefined;
const render = (index: number) => {
  const d = initialDraft(doc)[index]!;
  return renderToStaticMarkup(createElement(PageWidget, { block: d.block, id: d.key, index, onChange: noop, onBelow: noop }));
};

describe('C — éditeur natif : une section « à rédiger » est dite telle', () => {
  it('« Paragraphe 2 (à rédiger) », sans le badge « reliée à la donnée » ; le marqueur reste l’indication du champ', () => {
    const html = render(1);
    expect(plain(html)).toContain('Paragraphe 2 (à rédiger)');
    expect(html).not.toContain('valeur reliée');
    expect(html).not.toContain('reliée à la donnée');
    expect(html).toContain(`placeholder="${SECTION}"`);
  });

  it('ancien libellé « À rédiger dans le document » : même règle', () => {
    const html = render(4);
    expect(plain(html)).toContain('Paragraphe 5 (à rédiger)');
    expect(html).not.toContain('reliée à la donnée');
  });

  it('une autre valeur reliée, présente ou absente : « (valeur reliée) » et le badge, comme avant', () => {
    for (const [i, n] of [[2, 3], [3, 4]] as const) {
      const html = render(i);
      expect(plain(html)).toContain(`Paragraphe ${n} (valeur reliée)`);
      expect(html).toContain('reliée à la donnée');
      expect(html).not.toContain('à rédiger)');
    }
  });

  it('l’enregistrement est inchangé : un bloc « à rédiger » intact est gardé, saisi il est réécrit avec son rang', () => {
    const draft = initialDraft(doc);
    expect(draftEdit(draft[1]!)).toEqual({ kind: 'keep', from: 1 });
    const typed = { ...draft[1]!, dirty: true, block: { ...draft[1]!.block, text: 'Le portail ouvre aux agents.' } as NativeBlock };
    expect(draftEdit(typed)).toEqual({ kind: 'text', text: 'Le portail ouvre aux agents.', from: 1 });
  });
});
