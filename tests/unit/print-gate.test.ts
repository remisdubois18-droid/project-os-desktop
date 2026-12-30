/**
 * Port d'impression en PDF (demande L-17, `REP-20261006-1630-L-17.md`) : réservé aux modules `documents`, `finance`
 * (BAO-8-D1, CH-159 : PDF du budget), `analyses` et `reports` (D-274, CH-238 : dossier d'opportunité, rapport d'avancement), entrées
 * contrôlées avant l'imprimeur du processus principal, `UNSUPPORTED` sans imprimeur. L'impression réelle (fenêtre
 * cachée, session sans réseau) est essayée dans Electron : `tests/e2e/print-port.spec.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PRINT_MAX_INPUT_BYTES, scopedPrintPort } from '../../src/backend/app/print-gate';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';
import { FAKE_PDF, fakePrinter } from '../helpers/print';

const A4 = { orientation: 'landscape', pageSize: 'A4' } as const;
const DOC = '<!doctype html><html><head><meta charset="utf-8"></head><body><p>Essai</p></body></html>';

async function codeOf(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
    return undefined;
  } catch (e) {
    return (e as { code?: string }).code;
  }
}

describe('port d’impression en PDF', () => {
  it('refuse tout module autre que les documents, le budget, les analyses, les points d’avancement et les réunions, sans appeler l’imprimeur', async () => {
    const printer = fakePrinter();
    for (const id of ['recordings', 'connectors', 'extensions', 'core', 'ui']) {
      expect(await codeOf(scopedPrintPort(printer, id).htmlToPdf(DOC, A4)), id).toBe('FORBIDDEN');
    }
    expect(printer.calls).toEqual([]);
    await expect(scopedPrintPort(printer, 'recordings').htmlToPdf(DOC, A4)).rejects.toThrow('Seuls les modules des documents, du budget, des analyses, des points d’avancement et des réunions peuvent imprimer en PDF.');
  });

  it('BAO-8-D1 : le module du budget (`finance`) imprime', async () => {
    const printer = fakePrinter();
    expect(Array.from(await scopedPrintPort(printer, 'finance').htmlToPdf(DOC, A4))).toEqual(Array.from(FAKE_PDF));
    expect(printer.calls).toHaveLength(1);
    expect(await codeOf(scopedPrintPort(null, 'finance').htmlToPdf(DOC, A4))).toBe('UNSUPPORTED');
  });

  it('sans imprimeur (hors de l’application de bureau) : UNSUPPORTED, refus en français (MC89-L-5)', async () => {
    expect(await codeOf(scopedPrintPort(null, 'documents').htmlToPdf(DOC, A4))).toBe('UNSUPPORTED');
    await expect(scopedPrintPort(null, 'documents').htmlToPdf(DOC, A4)).rejects.toThrow(
      'Impression en PDF indisponible ici : elle demande l’application de bureau.',
    );
  });

  it('contrôle les entrées avant l’imprimeur : orientation, format, texte, taille', async () => {
    const printer = fakePrinter();
    const port = scopedPrintPort(printer, 'documents');
    const bad: [unknown, unknown][] = [
      [DOC, { orientation: 'landscape; } </style><img src=x><style>', pageSize: 'A4' }],
      [DOC, { orientation: 'portrait', pageSize: 'A5' }],
      [DOC, undefined],
      [{ html: DOC }, A4],
      ['é'.repeat(PRINT_MAX_INPUT_BYTES / 2 + 1), A4],
    ];
    for (const [html, options] of bad) {
      expect(await codeOf(port.htmlToPdf(html as string, options as typeof A4))).toBe('VALIDATION');
    }
    expect(printer.calls).toEqual([]);
    // À la borne exacte (octets UTF-8) : accepté.
    await port.htmlToPdf('a'.repeat(PRINT_MAX_INPUT_BYTES), A4);
    expect(printer.calls).toHaveLength(1);
  });

  it('transmet le document et des options normalisées ; rend une copie des octets', async () => {
    const printer = fakePrinter();
    const pdf = await scopedPrintPort(printer, 'documents').htmlToPdf(DOC, { orientation: 'portrait', pageSize: 'A4', extra: 1 } as never);
    expect(printer.calls).toEqual([{ html: DOC, options: { orientation: 'portrait', pageSize: 'A4' } }]);
    expect(Array.from(pdf)).toEqual(Array.from(FAKE_PDF));
    pdf[0] = 0;
    expect(FAKE_PDF[0]).toBe(0x25);
  });

  it('un rendu vide est une erreur nommée', async () => {
    const port = scopedPrintPort({ htmlToPdf: async () => new Uint8Array() }, 'documents');
    expect(await codeOf(port.htmlToPdf(DOC, A4))).toBe('INTERNAL');
  });
});

describe('port d’impression dans l’application backend', () => {
  let env: TestEnv;
  afterEach(() => env.cleanup());

  it('chaque module reçoit sa vue : documents, budget, analyses, points d’avancement et réunions impriment, les autres sont refusés ; sans imprimeur : UNSUPPORTED', async () => {
    env = testEnv();
    const seen = new Map<string, ModuleContext>();
    const spy = (m: BackendModule): BackendModule => ({ ...m, createHandlers: (ctx) => (seen.set(m.id, ctx), m.createHandlers?.(ctx) ?? {}) });
    const printer = fakePrinter();
    env.makeApp({ modules: BACKEND_MODULES.map(spy), printer });
    expect(Array.from(await seen.get('documents')!.print.htmlToPdf(DOC, A4))).toEqual(Array.from(FAKE_PDF));
    expect(Array.from(await seen.get('finance')!.print.htmlToPdf(DOC, A4))).toEqual(Array.from(FAKE_PDF));
    expect(Array.from(await seen.get('analyses')!.print.htmlToPdf(DOC, A4))).toEqual(Array.from(FAKE_PDF));
    expect(Array.from(await seen.get('reports')!.print.htmlToPdf(DOC, A4))).toEqual(Array.from(FAKE_PDF));
    expect(await codeOf(seen.get('recordings')!.print.htmlToPdf(DOC, A4))).toBe('FORBIDDEN');
    expect(printer.calls).toHaveLength(4);
    // L'imprimeur n'est pas exposé par les options publiques de l'application.
    const app2 = env.makeApp({ modules: BACKEND_MODULES.map(spy) });
    expect(Object.keys(app2.opts)).not.toContain('printer');
    expect(await codeOf(seen.get('documents')!.print.htmlToPdf(DOC, A4))).toBe('UNSUPPORTED');
  });
});
