/**
 * BAO-6 (D-255, D-256) : adoption d'Apache ECharts 6.1.0.
 * - Avis livré : le texte produit par `noticesText` pour le paquet installé contient la licence Apache-2.0, le `NOTICE`
 *   d'ECharts (« Apache ECharts ») et le texte BSD-3-Clause de d3 rangé dans `licenses/LICENSE-d3` (sous-dossier).
 * - Composant distribué : `echarts` est dans `SHIPPED` ; sa fermeture embarque `zrender` (BSD-3-Clause) et `tslib` (0BSD).
 * - Portée d'import : ECharts n'est permis que dans `renderer/components/chart/echarts-setup.ts`, par les spécificateurs
 *   découpés (`echarts/core`, `echarts/charts`, `echarts/components`, `echarts/renderers`, `echarts/lib/i18n/langFR.js`) ;
 *   `import 'echarts'` entier (toute la bibliothèque) est refusé partout. Script lancé sur un arbre `src/` témoin.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { noticesText, SHIPPED, shippedClosure } from '../../scripts/licences-lib.mjs';

type Entry = { name: string; version: string; license: string; dir: string };

describe('avis livré pour ECharts', () => {
  const closure = [...(shippedClosure(process.cwd(), ['echarts']) as Map<string, Entry>).values()];
  const text: string = noticesText(closure);

  it('fermeture : echarts 6.1.0 (Apache-2.0), zrender (BSD-3-Clause), tslib (0BSD)', () => {
    const byName = new Map(closure.map((e) => [e.name, e]));
    expect(byName.get('echarts')).toMatchObject({ version: '6.1.0', license: 'Apache-2.0' });
    expect(byName.get('zrender')).toMatchObject({ license: 'BSD-3-Clause' });
    expect(byName.get('tslib')).toMatchObject({ license: '0BSD' });
    expect(closure.every((e) => !e.name.startsWith('absent'))).toBe(true);
  });

  it('licence Apache-2.0 et NOTICE d’ECharts repris', () => {
    expect(text).toContain('echarts@6.1.0 — Apache-2.0');
    expect(text).toContain('Apache License');
    expect(text).toContain('Version 2.0, January 2004');
    expect(text).toContain('Apache ECharts\nCopyright 2017-2026 The Apache Software Foundation');
  });

  it('texte BSD-3-Clause de d3 (licenses/LICENSE-d3) repris', () => {
    const d3 = readFileSync(resolve('node_modules/echarts/licenses/LICENSE-d3'), 'utf8').trim();
    expect(d3).toContain('Copyright 2010-2016 Mike Bostock');
    const block = text.slice(text.indexOf('echarts@6.1.0'), text.indexOf('-'.repeat(78), text.indexOf('echarts@6.1.0')));
    expect(block).toContain(d3);
  });

  it('texte de zrender et de tslib repris', () => {
    expect(text).toContain('Copyright (c) 2017, Baidu Inc.');
    expect(text).toMatch(/tslib@[\d.]+ — 0BSD\n\nCopyright \(c\) Microsoft Corporation\./);
  });

  it('echarts est un composant distribué', () => {
    expect(SHIPPED).toContain('echarts');
  });
});

describe('licenses/ du paquet : lecture bornée', () => {
  let root: string | null = null;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = null;
  });
  it('lit les fichiers de licence d’un sous-dossier licenses/, pas les autres fichiers', () => {
    root = mkdtempSync(join(tmpdir(), 'bao6-licences-'));
    mkdirSync(join(root, 'licenses'));
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'LICENSE'), 'Texte racine');
    writeFileSync(join(root, 'licenses', 'LICENSE-x'), 'Texte du sous-composant X');
    writeFileSync(join(root, 'licenses', 'README.md'), 'Pas une licence');
    writeFileSync(join(root, 'docs', 'LICENSE-y'), 'Hors de licenses/');
    const out: string = noticesText([{ name: 'p', version: '1.0.0', license: 'MIT', dir: root }]);
    expect(out).toContain('Texte racine');
    expect(out).toContain('Texte du sous-composant X');
    expect(out).not.toContain('Pas une licence');
    expect(out).not.toContain('Hors de licenses/');
    expect(out.indexOf('Texte racine')).toBeLessThan(out.indexOf('Texte du sous-composant X'));
  });
  it('relance 1 : un LICENSE lien symbolique (racine ou licenses/) est lu ; un lien vers un dossier ne l’est pas', () => {
    root = mkdtempSync(join(tmpdir(), 'bao6-licences-'));
    mkdirSync(join(root, 'licenses'));
    mkdirSync(join(root, 'cible'));
    writeFileSync(join(root, 'cible', 'texte-racine.txt'), 'Texte racine par lien');
    writeFileSync(join(root, 'cible', 'texte-sous.txt'), 'Texte du sous-composant par lien');
    symlinkSync(join(root, 'cible', 'texte-racine.txt'), join(root, 'LICENSE'));
    symlinkSync(join(root, 'cible', 'texte-sous.txt'), join(root, 'licenses', 'LICENSE-z'));
    symlinkSync(join(root, 'cible'), join(root, 'NOTICE-dossier'));
    const out: string = noticesText([{ name: 'p', version: '1.0.0', license: 'MIT', dir: root }]);
    expect(out).toContain('p@1.0.0 — MIT\n\nTexte racine par lien\n\nTexte du sous-composant par lien\n');
  });
  it('un paquet sans sous-dossier licenses/ ne change pas', () => {
    root = mkdtempSync(join(tmpdir(), 'bao6-licences-'));
    writeFileSync(join(root, 'LICENSE'), 'Seul texte');
    const out: string = noticesText([{ name: 'p', version: '1.0.0', license: 'MIT', dir: root }]);
    expect(out).toContain('p@1.0.0 — MIT\n\nSeul texte\n');
  });
});

describe('portée d’ECharts', () => {
  const SCRIPT = resolve('scripts/check-boundaries.mjs');
  let root: string | null = null;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = null;
  });
  function check(files: Record<string, string>): { status: number | null; out: string } {
    root = mkdtempSync(join(tmpdir(), 'portee-echarts-'));
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    // Copie réduite du dépôt : aucune exception déclarée (les exceptions de main citent des fichiers absents ici, D-426).
    writeFileSync(join(root, 'exceptions.json'), '[]');
    const r = spawnSync(process.execPath, [SCRIPT, '--exceptions', join(root, 'exceptions.json')], { cwd: root, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  }
  const SPLIT = [
    "import * as echarts from 'echarts/core';",
    "import { BarChart } from 'echarts/charts';",
    "import { GridComponent, TooltipComponent, LegendComponent, AriaComponent } from 'echarts/components';",
    "import { SVGRenderer } from 'echarts/renderers';",
    "import langFR from 'echarts/lib/i18n/langFR.js';",
    'export const x = [echarts, BarChart, GridComponent, TooltipComponent, LegendComponent, AriaComponent, SVGRenderer, langFR];',
  ].join('\n');
  const WHOLE = "import * as echarts from 'echarts';\nexport const x = echarts;\n";
  const SETUP = 'src/renderer/components/chart/echarts-setup.ts';

  it('import découpé accepté dans echarts-setup.ts', () => {
    const r = check({ [SETUP]: SPLIT });
    expect(r.status, r.out).toBe(0);
  });

  it('import entier « echarts » refusé, même dans echarts-setup.ts', () => {
    const r = check({ [SETUP]: WHOLE });
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/echarts/);
  });

  it.each([
    'src/renderer/components/chart/Chart.tsx',
    'src/renderer/components/chart/sub/echarts-setup.ts',
    'src/renderer/features/finance/BudgetChart.tsx',
    'src/renderer/components/ui.tsx',
    'src/core/finance/x.ts',
    'src/backend/modules/finance/x.ts',
  ])('refusé dans %s', (path) => {
    for (const line of SPLIT.split('\n').slice(0, 5)) {
      const r = check({ [path]: `${line}\nexport const y = 1;\n` });
      expect(r.status, `${path} ${line}\n${r.out}`).toBe(1);
      expect(r.out).toMatch(/echarts/);
    }
  });

  it('le message nomme le seul fichier permis', () => {
    expect(check({ 'src/renderer/components/ui.tsx': "import { BarChart } from 'echarts/charts';\n" }).out).toContain('renderer/components/chart/echarts-setup.ts');
  });
});
