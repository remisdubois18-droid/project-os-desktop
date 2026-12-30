/**
 * TABLEAU-BLANC TB-3 — chargement des modules du noyau des schémas, une fois le tableau blanc branché.
 *
 * `model.ts` importe `whiteboard-model.ts`, `svg-writer.ts` importe `whiteboard-svg.ts`, `outline.ts` importe
 * `whiteboard-outline.ts` : si un fichier du tableau blanc importait en retour une valeur de `model`, de `svg-writer`, de
 * `outline` ou de `geometry`, l'ordre de chargement déciderait d'un plantage (`TypeError` à l'évaluation), que `tsc` ne voit
 * pas. Trois gardes :
 * 1. chaque module du dossier se charge **en premier** (registre des modules vidé avant chaque import) ;
 * 2. garde statique (B1) : un `whiteboard-*.ts` n'importe de valeur, dans son dossier, que de `model-rules`, de `svg-parts`
 *    et des autres `whiteboard-*` ; les imports de types seuls (`import type`) restent libres ;
 * 3. garde calculée (R10) : aucun nom exporté par `model-rules` ou `svg-parts` (fichiers internes) ne sort par l'index, sauf
 *    les six que d'autres modules réexportent par leur nom.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const DIR = join(__dirname, '../../src/core/diagrams');
const MODULES = readdirSync(DIR)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => f.slice(0, -3))
  .sort();

describe('TB-3 — chaque module du noyau des schémas se charge en premier', () => {
  it('le dossier porte les modules attendus, dont les deux fichiers internes', () => {
    expect(MODULES).toEqual(['as-template', 'bypass', 'drawing', 'from-visio', 'geometry', 'index', 'link-label', 'model', 'model-rules', 'orgchart', 'outline', 'pasted-table', 'png', 'procedure-check', 'procedure-table', 'routes', 'shapes', 'svg-parts', 'svg-writer', 'vsdx', 'whiteboard-image', 'whiteboard-model', 'whiteboard-outline', 'whiteboard-simplify', 'whiteboard-svg', 'whiteboard-templates', 'whiteboard-zones']);
  });

  it.each(MODULES)('« %s » importé en premier : aucun plantage à l’évaluation', async (name) => {
    vi.resetModules();
    const loaded = (await import(`../../src/core/diagrams/${name}.ts`)) as Record<string, unknown>;
    expect(Object.keys(loaded).length).toBeGreaterThan(0);
    // Après lui, l'index entier se charge aussi, et ses portes communes sont là.
    const index = (await import('../../src/core/diagrams/index')) as Record<string, unknown>;
    for (const gate of ['checkDiagram', 'diagramSvg', 'diagramOutline', 'checkWhiteboard', 'whiteboardSvg', 'whiteboardOutline']) expect(typeof index[gate]).toBe('function');
  });
});

/** Imports et réexports d'un fichier : `{ type: vrai pour « import type » ou « export type », from }`. */
function importsOf(source: string): { typeOnly: boolean; from: string; text: string }[] {
  const out: { typeOnly: boolean; from: string; text: string }[] = [];
  for (const m of source.matchAll(/^(import|export)\s+(type\s+)?[^;]*?\s+from\s+'([^']+)';/gm)) out.push({ typeOnly: m[2] !== undefined, from: m[3]!, text: m[0] });
  for (const m of source.matchAll(/^import\s+'([^']+)';/gm)) out.push({ typeOnly: false, from: m[1]!, text: m[0] });
  return out;
}

describe('TB-3 — garde statique des imports du tableau blanc (B1)', () => {
  const boards = MODULES.filter((m) => m.startsWith('whiteboard-'));
  const allowed = (from: string) => !from.startsWith('./') || from === './model-rules' || from === './svg-parts' || /^\.\/whiteboard-[a-z-]+$/.test(from);

  it('les fichiers du tableau blanc sont lus (TB-7 : `whiteboard-image` ; D-592 : `whiteboard-zones`, `whiteboard-templates`)', () => {
    expect(boards).toEqual(['whiteboard-image', 'whiteboard-model', 'whiteboard-outline', 'whiteboard-simplify', 'whiteboard-svg', 'whiteboard-templates', 'whiteboard-zones']);
  });

  it.each(boards)('« %s » : aucune valeur importée de `model`, `svg-writer`, `outline` ni `geometry`', (name) => {
    const source = readFileSync(join(DIR, `${name}.ts`), 'utf8');
    const found = importsOf(source);
    expect(found.length).toBeGreaterThan(0);
    expect(found.filter((i) => !i.typeOnly && !allowed(i.from)).map((i) => i.text)).toEqual([]);
    // Ni import dynamique ni `require` : la garde ci-dessus lit tout ce qui charge un module.
    expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
  });

  it('la lecture des imports reconnaît une valeur importée d’un module interdit (contrôle de la garde elle-même)', () => {
    const found = importsOf("import type { A } from './model';\nimport { b, type C } from './svg-writer';\nexport { d } from './geometry';\nimport { e } from './svg-parts';\nimport { z } from 'zod';\n");
    expect(found.filter((i) => !i.typeOnly && !allowed(i.from)).map((i) => i.from)).toEqual(['./svg-writer', './geometry']);
  });
});

describe('TB-3 — fichiers internes : rien ne sort par l’index, hors six noms réexportés (R10)', () => {
  const REEXPORTED = ['DIAGRAM_COLORS', 'DIAGRAM_ID_PATTERN', 'DIAGRAM_LIMITS', 'borderPoint', 'displayLabel', 'wrapLabel'];

  it('garde calculée sur les clés des modules', async () => {
    vi.resetModules();
    const index = (await import('../../src/core/diagrams/index')) as Record<string, unknown>;
    const rules = (await import('../../src/core/diagrams/model-rules')) as Record<string, unknown>;
    const parts = (await import('../../src/core/diagrams/svg-parts')) as Record<string, unknown>;
    const internal = [...Object.keys(rules), ...Object.keys(parts)];
    expect(internal.filter((k) => k in index).sort()).toEqual(REEXPORTED);
    // Les six noms réexportés sont les mêmes valeurs, pas des copies.
    for (const k of REEXPORTED) expect(index[k]).toBe(rules[k] ?? parts[k]);
    // Contrôle de la garde : les aides nommées par la fiche sont bien dans les fichiers internes (donc couvertes).
    for (const k of ['strict', 'id', 'coord', 'size', 'refusal', 'tooBig', 'newerFormatIn', 'ITEM_ID_PATTERN', 'CONTROL', 'labelProblem']) expect(Object.keys(rules)).toContain(k);
    for (const k of ['PALETTE', 'INK', 'LINE', 'FONT', 'FONT_SIZE', 'LINE_HEIGHT', 'CHAR_W', 'MARGIN', 'num', 'attrs', 'el', 'signs', 'splitSigns', 'textBlock']) expect(Object.keys(parts)).toContain(k);
  });

  it('branché par l’index : les quatre fichiers du tableau blanc y sont exportés en entier', async () => {
    vi.resetModules();
    const index = (await import('../../src/core/diagrams/index')) as Record<string, unknown>;
    for (const name of ['whiteboard-model', 'whiteboard-simplify', 'whiteboard-svg', 'whiteboard-outline']) {
      const own = (await import(`../../src/core/diagrams/${name}.ts`)) as Record<string, unknown>;
      for (const k of Object.keys(own)) expect(index[k], `${name} : ${k}`).toBe(own[k]);
    }
  });
});
