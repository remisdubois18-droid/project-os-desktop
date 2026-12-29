/**
 * Reconnaissance du texte des scans (D-1084) dans une page **en bac à sable** (`sealed-page.ts`), à la manière du lecteur de PDF
 * (`pdf-text-host.ts`). Le moteur et ses données sont ceux de l'application (`dist/scan-text/`), jamais téléchargés. Le résultat est
 * revérifié ici.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { checkScanResult, SCAN_LIMITS, type ScanKind, type ScanPageInput, type ScanResult } from '../core/documents/scan-text';
import { SealedPage, type SealedPageLimits } from './sealed-page';

const FOLDER = 'scan-text';

const page = new SealedPage({
  label: 'texte des scans',
  scheme: 'pos-scan-text',
  partition: 'pos-lecture-scans-isolee',
  script: [FOLDER, 'reader.js'],
  wasm: true,
  timeoutMs: SCAN_LIMITS.timeoutMs,
  maxMemoryBytes: 1536 * 1024 * 1024,
});

function components(): Omit<ScanPageInput, 'kind' | 'bytes'> {
  const file = (name: string): Uint8Array => new Uint8Array(readFileSync(join(__dirname, '..', FOLDER, name)));
  return {
    engine: file('tesseract-core.wasm'),
    model: new Uint8Array(gunzipSync(file('fra.traineddata.gz'))),
    decoders: { 'jbig2.wasm': file('jbig2.wasm'), 'openjpeg.wasm': file('openjpeg.wasm') },
  };
}

/** Texte reconnu dans `bytes` ; ne rejette jamais. */
export async function readScanInPage(input: { kind: ScanKind; bytes: Uint8Array }, limits: SealedPageLimits = {}): Promise<ScanResult> {
  if (input.bytes.length === 0 || input.bytes.length > SCAN_LIMITS.maxBytes) return { ok: false, error: 'unreadable' };
  let request: ScanPageInput;
  try {
    request = { ...components(), kind: input.kind, bytes: input.bytes };
  } catch {
    return { ok: false, error: 'stopped' };
  }
  const outcome = await page.run(request, {}, limits);
  if (!outcome.ok) return { ok: false, error: outcome.reason === 'stopped' ? 'stopped' : 'unreadable' };
  return checkScanResult(outcome.value) ?? { ok: false, error: 'unreadable' };
}
