/**
 * SAP-06 (audit du 21/12/2026) — lecture du texte des PDF reçus par un lecteur en bac à sable (fenêtre cachée du processus
 * principal dans l'application ; parcours réel : `tests/e2e/sap06-lecture-pdf-bac-a-sable.spec.ts`).
 * - La partie locale passe les **octets** au lecteur, jamais le chemin ; le résultat, non sûr, est revérifié : forme inattendue,
 *   texte démesuré ou lecteur en échec → « illisible », le document reste gardé.
 * - La lecture commune (`extractPdfText`, utilisée par la page en bac à sable) rend le même texte que le processus séparé sous
 *   Node, qui garde sa propre copie de la lecture.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { checkPdfTextResult, extractPdfText, PDF_TEXT_LIMITS, type PdfJsLike } from '../../src/core/documents/pdf-text-extract';
import { PDF_TEXT_NOTES, readPdfText } from '../../src/backend/util/pdf-text';
import { childProcessHost } from '../../src/backend/util/node-process';
import { makePdf, makeTruncatedPdf } from '../fixtures/visionneuse/pdf-builder';

const dir = mkdtempSync(join(tmpdir(), 'sap06-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function pdfWith(lines: string[]): Buffer {
  const body = lines.map((l, i) => `BT /F1 12 Tf 40 ${500 - i * 20} Td (${l.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>',
    `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const file = (name: string, bytes: Buffer) => {
  const p = join(dir, name);
  writeFileSync(p, bytes);
  return p;
};

describe('SAP-06 — la partie locale passe les octets au lecteur en bac à sable, et revérifie sa réponse', () => {
  const pdf = file('diagnostic.pdf', pdfWith(['Rapport de diagnostic', 'Presence de plomb.']));

  it('les octets du fichier, jamais un chemin ; un résultat sain devient le texte cherchable', async () => {
    let received: unknown;
    const r = await readPdfText(pdf, childProcessHost, async (bytes) => {
      received = bytes;
      return { ok: true, pages: [['Rapport de diagnostic', 'Presence de plomb.']], cut: false };
    });
    expect(received).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(received as Uint8Array).toString('latin1').startsWith('%PDF-1.4')).toBe(true);
    expect(r).toEqual({ text: 'Rapport de diagnostic\nPresence de plomb.', note: null });
  });

  it.each([
    ['forme inattendue', { ok: true, pages: 'texte' }],
    ['ligne qui n’est pas un texte', { ok: true, pages: [[{ x: 1 }]], cut: false }],
    ['trop de pages', { ok: true, pages: Array.from({ length: PDF_TEXT_LIMITS.maxPages + 1 }, () => []), cut: false }],
    ['texte démesuré', { ok: true, pages: [['x'.repeat(PDF_TEXT_LIMITS.maxChars * 2 + 10)]], cut: false }],
    ['code d’erreur inconnu', { ok: false, error: 'autre' }],
    ['rien', undefined],
  ])('réponse hostile (%s) : illisible, rien de la réponse n’est gardé', async (_label, value) => {
    expect(await readPdfText(pdf, childProcessHost, async () => value)).toEqual({ text: '', note: PDF_TEXT_NOTES.unreadable });
  });

  it('lecteur en échec : illisible ; protégé par mot de passe : la note le dit', async () => {
    expect(await readPdfText(pdf, childProcessHost, async () => Promise.reject(new Error('fenêtre arrêtée')))).toEqual({ text: '', note: PDF_TEXT_NOTES.unreadable });
    expect(await readPdfText(pdf, childProcessHost, async () => ({ ok: false, error: 'password' }))).toEqual({ text: '', note: PDF_TEXT_NOTES.password });
  });

  it('au-delà de 50 Mio : le lecteur n’est pas appelé', async () => {
    const { truncateSync } = await import('node:fs');
    const big = file('gros.pdf', Buffer.from('%PDF-1.4\n'));
    truncateSync(big, 50 * 1024 * 1024 + 1);
    let called = false;
    expect(await readPdfText(big, childProcessHost, async () => {
      called = true;
      return null;
    })).toEqual({ text: '', note: PDF_TEXT_NOTES.tooLarge });
    expect(called).toBe(false);
  });

  it('vérification : un résultat sain passe tel quel', () => {
    expect(checkPdfTextResult({ ok: true, pages: [['a'], []], cut: true })).toEqual({ ok: true, pages: [['a'], []], cut: true });
    expect(checkPdfTextResult({ ok: false, error: 'password' })).toEqual({ ok: false, error: 'password' });
  });
});

describe('SAP-06 — même texte par la lecture commune (page en bac à sable) et par le processus séparé sous Node', () => {
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;
  const cases: [string, Buffer][] = [
    ['une page, deux lignes', pdfWith(['Proces-verbal de reception', 'Reserve : fissure sur la facade nord.'])],
    ['six pages', makePdf(6)],
    ['PDF abîmé', makeTruncatedPdf()],
  ];
  it.each(cases)('%s', async (name, bytes) => {
    const path = file(`${name.replace(/\W+/g, '-')}.pdf`, bytes);
    const viaNode = await readPdfText(path, childProcessHost, null);
    const result = await extractPdfText(pdfjs as unknown as PdfJsLike, new Uint8Array(bytes));
    const viaPage = await readPdfText(path, childProcessHost, async () => result);
    expect(viaPage).toEqual(viaNode);
  });
});
