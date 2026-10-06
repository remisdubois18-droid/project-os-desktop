/**
 * Double d'essai de l'imprimeur en PDF du processus principal (demande L-17) : rend des octets PDF factices et garde
 * chaque document reçu. Pour les essais des modules (`makeApp({ printer })`) ; l'impression réelle est essayée dans
 * l'application construite (`tests/e2e/print-port.spec.ts`).
 */
import type { HtmlPrinter, PrintOptions } from '../../src/backend/app/print-gate';

export interface FakePrinter extends HtmlPrinter {
  calls: { html: string; options: PrintOptions }[];
}

export const FAKE_PDF = new TextEncoder().encode('%PDF-1.7\n% document factice des essais\n%%EOF\n');

export function fakePrinter(): FakePrinter {
  const calls: FakePrinter['calls'] = [];
  return {
    calls,
    async htmlToPdf(html, options) {
      calls.push({ html, options });
      return FAKE_PDF.slice();
    },
  };
}
