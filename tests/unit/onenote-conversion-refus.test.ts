/**
 * Revue d'écrans V11c, défaut 19 (UC-25) — côté service : le refus d'une conversion en PDF nomme le format par son
 * extension, jamais par le nom interne du fichier de la version (« v1-N-1 … »), et la liste des formats que l'écran juge
 * convertibles (`PDF_CONVERTIBLE` dans `ExportPdfAction.tsx`) reste celle du convertisseur du service.
 *
 * Les essais d'écran sont dans `tests/unit-web/onenote-actions-pdf.test.ts`. La liste de l'écran est lue dans le texte du
 * composant (pas importée) : ce fichier est vérifié par le projet de types de Node, qui n'a ni DOM ni JSX.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { converterFamilyOf } from '../../src/backend/modules/documents/converter';
import { previewPdf, unsupportedPdfFormat } from '../../src/backend/modules/documents/conversions';

function screenPattern(): RegExp {
  const source = readFileSync('src/renderer/features/documents/ExportPdfAction.tsx', 'utf8');
  const m = /const PDF_CONVERTIBLE = \/(.*)\/([a-z]*);/.exec(source);
  if (!m) throw new Error('PDF_CONVERTIBLE introuvable dans ExportPdfAction.tsx');
  return new RegExp(m[1]!, m[2]);
}

describe('V11c (19) — le refus du service ne cite pas l’identifiant interne', () => {
  it('la liste des formats de l’écran est celle du convertisseur du service', () => {
    const pattern = screenPattern();
    for (const ext of ['docx', 'dotx', 'odt', 'fodt', 'doc', 'rtf', 'xlsx', 'ods', 'xlsb', 'pptx', 'odp', 'fodp', 'odg', 'vsdx', 'vsd', 'pub', 'one', 'pdf', 'txt', 'eml', 'mpp', 'xml', 'accdb', 'png', 'pages', 'docx.bak']) {
      const name = `v1-N-1 Fichier.${ext}`;
      expect(pattern.test(name), name).toBe(converterFamilyOf(name) !== null);
    }
  });

  it('« Aperçu fidèle » d’une version .one : format nommé par son extension, jamais « v1-N-1 »', async () => {
    const d = { versionFile: () => ({ fileName: 'v1-N-1 Carnet fictif.one', path: '/inutile', version: 1 }) } as never;
    const e = await previewPdf(d, {} as never, { documentId: 'd1', versionId: 'v1' }).catch((x: Error) => x);
    expect((e as Error).message).toContain('.one');
    expect((e as Error).message).not.toContain('v1-N-1');
    expect(JSON.stringify((e as { details?: unknown }).details ?? {})).not.toContain('v1-N-1');
  });

  it('même phrase pour l’export en PDF', () => {
    const e = unsupportedPdfFormat('Export en PDF', 'v1-N-1 Carnet fictif.one');
    expect(e.message).toBe('Export en PDF : le format « .one » n’est pas pris en charge par la conversion en PDF.');
  });
});
