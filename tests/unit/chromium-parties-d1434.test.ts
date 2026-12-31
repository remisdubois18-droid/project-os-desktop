/**
 * D-1434 : parties de Chromium sous LGPL ou MPL nommées dans l'avis livré et dans la liste des composants. La liste d'Electron
 * installé est relue : une partie nouvelle ou disparue doit être rangée dans `scripts/chromium-parties.mjs`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CHROMIUM_MENTIONS_ONLY,
  CHROMIUM_NAMED_ELSEWHERE,
  CHROMIUM_NOT_IN_WINDOWS,
  CHROMIUM_WINDOWS_PARTS,
  REVIEWED_CHROMIUM,
  reciprocalTitles,
} from '../../scripts/chromium-parties.mjs';
import { componentsList } from '../../scripts/composants-livres.mjs';
import { CHROMIUM_VERSION, ELECTRON_VERSION } from '../../scripts/prepare-sources-tierces.mjs';

const licences = resolve('node_modules/electron/dist/LICENSES.chromium.html');
const notice = readFileSync(resolve('resources/LOGICIELS-LIBRES.txt'), 'utf8');
const sorted = (names: readonly string[]) => [...names].sort();

describe('parties de Chromium sous LGPL ou MPL (D-1434)', () => {
  it('tri relu pour la version de Chromium livrée', () => {
    expect(REVIEWED_CHROMIUM).toBe(CHROMIUM_VERSION);
  });

  it.skipIf(!existsSync(licences))('chaque partie citée par la liste d’Electron est rangée, une seule fois', () => {
    const known = [...CHROMIUM_WINDOWS_PARTS.flatMap((p) => p.titles), ...CHROMIUM_NAMED_ELSEWHERE, ...Object.values(CHROMIUM_NOT_IN_WINDOWS).flat(), ...CHROMIUM_MENTIONS_ONLY];
    expect(new Set(known).size).toBe(known.length);
    expect(sorted(reciprocalTitles(readFileSync(licences, 'utf8')))).toEqual(sorted(known));
  });

  it('lecture de la liste : LGPL et MPL retenues, Android et licences libres simples écartées', () => {
    const part = (title: string, homepage: string, text: string) => `<div class="product">\n<span class="title">${title}</span>\n<span class="homepage"><a href="${homepage}">site</a></span>\n<pre>${text}</pre></div>`;
    const html = [
      part('Alpha', 'https://exemple.test', 'GNU LESSER GENERAL\n PUBLIC LICENSE'),
      part('Beta', 'https://exemple.test', ' * Mozilla Public\n * License Version 1.1'),
      part('Gamma', 'https://exemple.test', 'MIT License. NOT LIMITED TO THE IMPLIED WARRANTIES'),
      part('Delta', 'https://dl.google.com/dl/android/maven2/x.aar', 'Mozilla Public License'),
    ].join('\n');
    expect(reciprocalTitles(html)).toEqual(['Alpha', 'Beta']);
  });

  it('l’avis livré nomme chaque partie avec sa licence, et dit où sont ses sources', () => {
    const paragraph = notice.slice(notice.indexOf('- Parties de Chromium'), notice.indexOf('- MPXJ'));
    for (const { name, license } of CHROMIUM_WINDOWS_PARTS) {
      expect(paragraph, name).toContain(name);
      // `MPL-2.0`, `MPL-1.1`, `LGPL-2.0-or-later` : la partie commune, telle que l'avis l'écrit.
      for (const id of license.match(/\bL?G?M?PL-[\d.]*\d/g) ?? []) expect(paragraph, `${name} ${id}`).toContain(id);
    }
    expect(paragraph).toContain('LICENSES.chromium.html');
    expect(notice).toContain(`https://chromium.googlesource.com/chromium/src/+/refs/tags/${CHROMIUM_VERSION}`);
    expect(notice).toContain(`https://github.com/electron/electron/tree/v${ELECTRON_VERSION}/patches`);
    const axe = CHROMIUM_WINDOWS_PARTS.find((p) => p.name === 'axe-core');
    expect(notice).toContain(axe?.source);
    expect(paragraph).toContain(`axe-core ${axe?.version}`);
    // Ce qui n'est pas dans la version Windows n'est pas annoncé comme livré.
    for (const name of Object.values(CHROMIUM_NOT_IN_WINDOWS).flat()) expect(paragraph, name).not.toContain(name);
  });

  it('la liste des composants les range sous Chromium, avec l’adresse de leurs sources', () => {
    const { components } = componentsList({ version: '9.9.9', stamp: { commit: 'abcdef123', dirty: false, builtAt: '2026-12-30T10:00:00Z' }, bundled: bundled() });
    const parts = components.find((c) => c.name === 'Chromium')?.components ?? [];
    expect(parts.map((p) => p.name)).toEqual(CHROMIUM_WINDOWS_PARTS.map((p) => p.name));
    for (const p of parts) {
      expect(p.version, p.name).toBeTruthy();
      expect(p.licenses?.[0], p.name).toMatchObject({ expression: expect.stringMatching(/LGPL|MPL/) as string });
      expect(p.externalReferences?.[0], p.name).toMatchObject({ type: 'source-distribution', url: expect.stringMatching(/^https:\/\//) as string });
    }
  });
});

/** Les paquets npm qu'exige la liste, sans relire tout le verrou. */
function bundled() {
  const lock = (JSON.parse(readFileSync(resolve('package-lock.json'), 'utf8')) as { packages: Record<string, { version: string; license?: string }> }).packages;
  return ['electron', 'sherpa-onnx-node', 'sherpa-onnx-win-x64'].map((name) => {
    const entry = lock[`node_modules/${name}`]!;
    return { name, version: entry.version, license: entry.license ?? 'MIT', dir: join(resolve('node_modules'), name) };
  });
}
