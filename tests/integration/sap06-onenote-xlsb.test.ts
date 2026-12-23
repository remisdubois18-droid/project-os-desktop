/**
 * SAP-06 (audit du 21/12/2026), suite — sections OneNote et export XLSB confiés à une page en bac à sable du processus principal
 * (parcours réel : `tests/e2e/sap06-onenote-xlsb-bac-a-sable.spec.ts`). La partie locale ne passe que des octets, n'écrit rien sur
 * le disque, ne lance aucun processus, et ne croit pas ce que la page rend : une réponse hostile est un refus, jamais un résultat
 * partiel ni une reprise hors du bac à sable.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { declarePackaged } from '../../src/backend/app/packaged';
import { exportXlsbValues, type XlsbPort } from '../../src/backend/modules/documents/xlsb';
import { sha256 } from '../../src/backend/util/hash';
import { runOneWasm } from '../../src/backend/util/one-wasm-host';
import { PDF_TEXT_NOTES, readPdfText } from '../../src/backend/util/pdf-text';
import { ONE_LIMITS } from '../../src/core/documents/one';
import type { OnePageInput, XlsbPageInput } from '../../src/core/documents/sealed-readers';
import { xlsbFixture } from '../../scripts/sheetjs/fixtures';
// @ts-expect-error Offline preparation script is JavaScript.
import { prepareSheetjs } from '../../scripts/sheetjs/prepare.mjs';

const root = mkdtempSync(join(tmpdir(), 'sap06-pages-'));
const component = join(root, 'component');
let convert: (bytes: Uint8Array) => { bytes: Uint8Array; counts: Record<string, number> };
beforeAll(async () => {
  prepareSheetjs(component);
  ({ convert } = await import(pathToFileURL(resolve(component, 'worker.mjs')).href));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const neverHost = { fork: () => { throw new Error('processus lancé'); } };

describe('export XLSB par la page isolée', () => {
  const source = xlsbFixture();
  const run = (page: NonNullable<XlsbPort['page']>) =>
    exportXlsbValues({ source, fileName: 'fictif.xlsx' }, { componentDirectory: component, run: async () => { throw new Error('processus lancé'); }, tempRoot: root, page });

  it('la page reçoit le moteur vérifié et les octets du classeur ; rien n’est écrit sur le disque', async () => {
    let received: XlsbPageInput | undefined;
    const result = await run(async (input) => {
      received = input;
      return { ok: true, value: { ok: true, ...convert(new Uint8Array(input.source)) } };
    });
    expect(Object.keys(received!).sort()).toEqual(['engine', 'source', 'worker']);
    expect(sha256(received!.source)).toBe(sha256(source));
    expect(sha256(received!.engine)).toBe(sha256(readFileSync(join(component, 'xlsx.mjs'))));
    expect(result.sourceSha256).toBe(sha256(source));
    expect(sha256(result.bytes)).toBe(sha256(convert(new Uint8Array(source)).bytes));
    expect(readdirSync(root)).toEqual(['component']);
  });

  const good = () => convert(new Uint8Array(source));
  it.each<[string, () => unknown, RegExp]>([
    ['rien', () => undefined, /s’est arrêtée/],
    ['issue inconnue', () => ({ ok: false, reason: 'autre' }), /s’est arrêtée/],
    ['délai', () => ({ ok: false, reason: 'timeout' }), /délai/],
    ['mémoire', () => ({ ok: false, reason: 'memory' }), /mémoire/],
    ['octets absents', () => ({ ok: true, value: { ok: true, counts: good().counts } }), /protocole/],
    ['octets en texte', () => ({ ok: true, value: { ok: true, bytes: 'PK', counts: good().counts } }), /protocole/],
    ['résultat démesuré', () => ({ ok: true, value: { ok: true, bytes: new Uint8Array(10 * 1024 * 1024 + 1), counts: good().counts } }), /protocole/],
    ['comptes différents', () => ({ ok: true, value: { ok: true, bytes: good().bytes, counts: { ...good().counts, cells: 1 } } }), /compteurs/],
    ['comptes absents', () => ({ ok: true, value: { ok: true, bytes: good().bytes } }), /compteurs/],
    ['classeur XLSX rendu à la place', () => ({ ok: true, value: { ok: true, bytes: new Uint8Array(source), counts: good().counts } }), /XLSB de données/],
    ['refus du moteur', () => ({ ok: true, value: { ok: false, error: 'NUMERIC_LOSS' } }), /valeur numérique/],
    ['refus inconnu', () => ({ ok: true, value: { ok: false, error: '<b>x</b>' } }), /non qualifiée/],
  ])('réponse hostile ou refus (%s) : refusé, sans repli sur un processus', async (_label, value, message) => {
    const failure = await run(async () => value()).then(() => null, (e: Error) => e);
    expect(failure?.message).toMatch(message);
    expect(failure?.message).not.toMatch(/processus lancé|<b>/);
  });

  it('un échec de l’échange est un refus, et l’export suivant marche', async () => {
    await expect(run(async () => Promise.reject(new Error('canal fermé')))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    await expect(run(async (input) => ({ ok: true, value: { ok: true, ...convert(new Uint8Array(input.source)) } }))).resolves.toMatchObject({ fidelity: 2 });
  });
});

describe('section OneNote par la page isolée', () => {
  const module = Buffer.from('module fictif');
  const input = Buffer.from('section fictive');
  const run = (reader: (i: OnePageInput, timeoutMs: number) => Promise<unknown>, over: object = {}) =>
    runOneWasm({ module, moduleSha256: sha256(module), mode: '--read-section', input, ...over }, neverHost, reader);
  const bytes = (text: string) => new Uint8Array(Buffer.from(text));

  it('la page reçoit des octets et le délai ; sa sortie prend la forme de celle d’un processus', async () => {
    let received: [OnePageInput, number] | undefined;
    const r = await run(async (i, t) => {
      received = [i, t];
      return { ok: true, value: { code: 0, output: bytes('{"ok":true,"é":1}') } };
    });
    expect(Buffer.from(received![0].input).toString()).toBe('section fictive');
    expect(received![1]).toBe(ONE_LIMITS.timeoutMs);
    expect(r).toEqual({ code: 0, stdout: '{"ok":true,"é":1}\n', stderr: '', timedOut: false, outputExceeded: false });
  });

  it.each<[string, unknown, object]>([
    ['délai', { ok: false, reason: 'timeout' }, { code: null, stdout: '', timedOut: true }],
    ['mémoire', { ok: false, reason: 'memory' }, { code: null, stdout: '', timedOut: false }],
    ['rien', undefined, { code: null, stdout: '' }],
    ['code en texte', { ok: true, value: { code: '0', output: new Uint8Array(2) } }, { code: null, stdout: '' }],
    ['sortie en texte', { ok: true, value: { code: 0, output: '{}' } }, { code: null, stdout: '' }],
    ['sortie démesurée', { ok: true, value: { code: 0, output: new Uint8Array(ONE_LIMITS.outputBytes) } }, { code: null, stdout: '' }],
    ['piège du module', { ok: true, value: { code: 70, output: new Uint8Array(0) } }, { code: 70, stdout: '' }],
  ])('réponse hostile ou arrêt (%s) : échec fermé, jamais un texte partiel ni un processus', async (_label, value, expected) => {
    expect(await run(async () => value)).toMatchObject(expected);
  });

  it('module d’une autre empreinte, ou section trop grande : la page n’est pas appelée', async () => {
    let called = false;
    const reader = async () => { called = true; return undefined; };
    await expect(run(reader, { moduleSha256: 'b'.repeat(64) })).rejects.toThrow();
    expect(JSON.parse((await run(reader, { input: Buffer.alloc(ONE_LIMITS.inputBytes + 2) })).stdout)).toMatchObject({ error: { code: 'INPUT_LIMIT' } });
    expect(called).toBe(false);
  });
});

describe('application installée sans page isolée', () => {
  it('PDF, OneNote et XLSB sont refusés : aucun processus n’est lancé à la place', async () => {
    const pdf = join(mkdtempSync(join(tmpdir(), 'sap06-installee-')), 'recu.pdf');
    writeFileSync(pdf, '%PDF-1.4');
    const host = vi.fn();
    declarePackaged(true);
    try {
      expect(await readPdfText(pdf, host as never, null)).toEqual({ text: '', note: PDF_TEXT_NOTES.unreadable });
      await expect(runOneWasm({ module: new Uint8Array(8), moduleSha256: 'a'.repeat(64), mode: '--read-section' }, host as never, null)).rejects.toThrow(/bac à sable/);
      await expect(exportXlsbValues({ source: Buffer.from('PK'), fileName: 'recu.xlsx' })).rejects.toThrow(/conversion isolée indisponible/);
      expect(host).not.toHaveBeenCalled();
    } finally {
      declarePackaged(false);
      rmSync(dirname(pdf), { recursive: true, force: true });
    }
  });
});
