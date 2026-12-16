/**
 * Chantier L, mission 2 — fichiers RÉELS de la machine, quand ils existent : les modèles de présentation (`.otp`) et
 * de classeur (`.ots`) livrés avec LibreOffice sont lus, prévisualisés et régénérés par les adaptateurs du module
 * Documents sans erreur, et le fichier produit se relit. Contrôle de robustesse, pas une preuve de la matrice (aucune
 * marque `formats:…`) : ignoré quand LibreOffice n'est pas installé.
 */
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { CONVERTER_ENV, locateConverter } from '../../src/backend/modules/documents/converter';
import { estLibreOffice } from '../helpers/exigence-composants.mjs';

/**
 * Dossier des modèles livrés avec LibreOffice : sous Linux, celui d'avant ; ailleurs (D-228), à côté du LibreOffice retenu
 * par la recherche du produit (`<installation>/program/soffice.exe` → `<installation>/share/template/common` sous
 * Windows). Fichiers de la machine, robustesse hors matrice : absents, l'essai s'ignore (jamais exigé par la recette :
 * leur présence dépend de l'installation de LibreOffice, pas d'une fonction du produit).
 */
function modelesLibreOffice(): string {
  if (process.platform === 'linux') return '/usr/lib/libreoffice/share/template/common';
  const saved = process.env[CONVERTER_ENV];
  delete process.env[CONVERTER_ENV];
  try {
    // D-373 : seul LibreOffice compte (Office du poste, `office:…`, n'a pas de modèles).
    const found = locateConverter().path;
    const exe = estLibreOffice(found) ? found : null;
    return exe ? join(dirname(dirname(realpathSync(exe))), 'share', 'template', 'common') : join(tmpdir(), 'pas-de-libreoffice');
  } finally {
    if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
  }
}

const ROOT = modelesLibreOffice();
const found = (dir: string, ext: string): string[] => {
  const d = join(ROOT, dir);
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(ext)).map((f) => join(d, f)) : [];
};
const REAL = [...found('presnt', '.otp'), ...found('wizard/styles', '.ots')];

const tmp = mkdtempSync(join(tmpdir(), 'formats-reels-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe.skipIf(REAL.length === 0)('modèles réels de LibreOffice (présents sur la machine)', () => {
  it.each(REAL)('%s : inspecté, prévisualisé, régénéré et relu sans erreur', (file) => {
    const adapter = adapterFor(file);
    expect(adapter.format).toBe(file.endsWith('.otp') ? 'odp' : 'ods');
    const inspected = adapter.inspect(file);
    expect(inspected.unreadable).toEqual([]);
    const model = { scalars: {}, lists: {} };
    const preview = adapter.preview(file, model);
    expect(preview.report.leftover).toEqual([]);
    const out = join(tmp, `${adapter.format}-${Math.random().toString(36).slice(2)}${adapter.outputExtension}`);
    adapter.render(file, model, out);
    const again = adapter.inspect(out);
    expect(again.slots).toEqual(inspected.slots);
    expect(again.activeContent).toEqual(inspected.activeContent);
    expect(adapter.read(out).text).toBe(adapter.read(file).text);
  });
});
