/**
 * SCHEMAS T2 — gardes des paquets et des sources (`docs/DEPENDENCIES.md`, revue du 2026-11-19 ; modèle : `bao3-garde-licence`).
 * - Paquets écartés (réponses du propriétaire, étude § 3) : aucun `tldraw`, `@tldraw/*`, `@excalidraw/*`, `mind-elixir`, `bpmn-js`
 *   ni dans le verrou, ni dans les sources.
 * - React Flow et dagre : versions exactes, en `devDependencies` seulement (D-226) ; fermeture sous licences permissives.
 * - Sources des schémas : la brique n'est importée que dans `renderer/components/diagram/` ; `proOptions` et
 *   `hideAttribution` jamais employés (la mention reste) ; aucun HTML injecté ; aucune adresse, police ni ressource dans les
 *   feuilles ; la politique de contenu de la fenêtre est celle d'avant.
 * - L'écran des schémas n'appelle qu'une liste fermée de méthodes : en particulier, **aucune lecture de tâche**
 *   (`items.get`, `items.list`) — les titres viennent des éléments déjà lus par la page du projet.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { isPermissive } from '../../scripts/licences-lib.mjs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version?: string; license?: string; dev?: boolean }> };
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const read = (f: string) => ({ f: f.replace(/\\/g, '/'), text: readFileSync(f, 'utf8') });
const FEATURE = walk('src/renderer/features/diagrams').map(read);
const CANVAS = walk('src/renderer/components/diagram').map(read);
const CORE = walk('src/core/diagrams').map(read);
const BACKEND = readdirSync('src/backend/modules/documents').filter((f) => f.startsWith('diagram-')).map((f) => read(join('src/backend/modules/documents', f)));
const ALL_SRC = walk('src').filter((f) => /\.(ts|tsx|css|html)$/.test(f)).map(read);

/** Version exacte (ni ^ ni ~ ni intervalle). */
const EXACT = /^\d+\.\d+\.\d+$/;

describe('SCHEMAS — paquets écartés et paquets retenus', () => {
  it('aucun paquet tldraw, Excalidraw, Mind Elixir ni bpmn-js dans le verrou ni dans package.json', () => {
    const banned = /(^|\/)(tldraw|@tldraw\/|@excalidraw\/|excalidraw|mind-elixir|bpmn-js|bpmn-moddle|diagram-js|bpmn-font)/i;
    expect(Object.keys(lock.packages).filter((k) => banned.test(k.replace(/^.*node_modules\//, '')))).toEqual([]);
    for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) expect(banned.test(name), name).toBe(false);
  });

  it('aucune source n’importe un paquet écarté', () => {
    const banned = /from\s+['"](tldraw|@tldraw\/|@excalidraw\/|mind-elixir|bpmn-js)|import\(\s*['"](tldraw|@tldraw\/|@excalidraw\/|mind-elixir|bpmn-js)/;
    for (const { f, text } of ALL_SRC) expect(banned.test(code(text)), f).toBe(false);
  });

  // OPS-R02 (audit du 17/12) : la version vient de package.json, jamais d'un numéro recopié ici ; une montée corrective
  // proposée par Dependabot passe sans retouche de l'essai tant que la version reste exacte et la licence permissive.
  it('React Flow et dagre : versions exactes, en devDependencies seulement, identiques dans le verrou', () => {
    for (const name of ['@xyflow/react', '@dagrejs/dagre']) {
      const declared = pkg.devDependencies?.[name];
      expect(declared, name).toMatch(EXACT);
      expect(pkg.dependencies?.[name], name).toBeUndefined();
      expect(lock.packages[`node_modules/${name}`]?.version, name).toBe(declared);
    }
    for (const name of ['@xyflow/system', '@dagrejs/graphlib', 'zustand']) expect(lock.packages[`node_modules/${name}`]?.version, name).toMatch(EXACT);
  });

  it('fermeture : licences lues dans chaque paquet installé, toutes permissives ; d3-ease est sous BSD-3-Clause', () => {
    const closure = ['@xyflow/react', '@xyflow/system', '@dagrejs/dagre', '@dagrejs/graphlib', 'zustand', 'use-sync-external-store', 'classcat', 'd3-color', 'd3-dispatch', 'd3-drag', 'd3-ease', 'd3-interpolate', 'd3-selection', 'd3-timer', 'd3-transition', 'd3-zoom'];
    const found: Record<string, string> = {};
    for (const name of closure) {
      const license = (JSON.parse(readFileSync(join('node_modules', name, 'package.json'), 'utf8')) as { license?: string }).license ?? '';
      expect(isPermissive(license), `${name} : ${license}`).toBe(true);
      expect(readdirSync(join('node_modules', name)).some((f) => /^licen[cs]e/i.test(f)), `${name} : fichier de licence`).toBe(true);
      found[name] = license;
    }
    expect(found['@xyflow/react']).toBe('MIT');
    expect(found['@dagrejs/dagre']).toBe('MIT');
    expect(found['d3-zoom']).toBe('ISC');
    expect(found['d3-ease']).toBe('BSD-3-Clause');
  });

  it('paquets installés : ni code évalué, ni WebAssembly, ni requête, ni travailleur ; feuille sans adresse ni police', () => {
    const risky = /\beval\(|new Function\(|WebAssembly|\bfetch\(|XMLHttpRequest|new Worker\(|importScripts|sendBeacon|new WebSocket|EventSource/;
    for (const name of ['@xyflow/react/dist/esm/index.js', '@xyflow/system/dist/esm/index.js', '@dagrejs/dagre/dist/dagre.esm.js', '@dagrejs/graphlib/dist/graphlib.esm.js']) {
      expect(risky.test(readFileSync(join('node_modules', name), 'utf8')), name).toBe(false);
    }
    const css = readFileSync('node_modules/@xyflow/react/dist/style.css', 'utf8');
    expect(css).not.toMatch(/url\(|@font-face|@import|https?:/);
  });
});

describe('SCHEMAS — sources', () => {
  it('la brique n’est importée que dans renderer/components/diagram/ ; le noyau et le service ne la connaissent pas', () => {
    const lib = /['"](@xyflow\/[^'"]*|@dagrejs\/[^'"]*|d3-[a-z]+|zustand[^'"]*)['"]/;
    for (const { f, text } of [...FEATURE, ...CORE, ...BACKEND]) expect(lib.test(code(text)), f).toBe(false);
    const imports = CANVAS.flatMap(({ text }) => [...code(text).matchAll(/from '(@[a-z]+\/[^']+)'|import '(@[a-z]+\/[^']+)'/g)].map((m) => m[1] ?? m[2]!));
    expect([...new Set(imports)].sort()).toEqual(['@dagrejs/dagre', '@xyflow/react', '@xyflow/react/dist/style.css']);
  });

  it('la mention « React Flow » reste : ni proOptions ni hideAttribution', () => {
    for (const { f, text } of [...FEATURE, ...CANVAS]) expect(/proOptions|hideAttribution/.test(code(text)), f).toBe(false);
  });

  it('aucun HTML injecté : ni innerHTML, ni dangerouslySetInnerHTML, ni insertAdjacentHTML, ni document.write', () => {
    for (const { f, text } of [...FEATURE, ...CANVAS]) expect(/innerHTML|dangerouslySetInnerHTML|insertAdjacentHTML|outerHTML|document\.write|DOMParser|createContextualFragment/.test(code(text)), f).toBe(false);
  });

  it('aucun code évalué, aucune requête, aucun travailleur dans les sources des schémas', () => {
    for (const { f, text } of [...FEATURE, ...CANVAS, ...CORE, ...BACKEND]) {
      expect(/\beval\(|new Function\(|WebAssembly|\bfetch\(|XMLHttpRequest|new Worker\(|importScripts|sendBeacon|WebSocket|https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(code(text)), f).toBe(false);
    }
  });

  it('feuilles des schémas : ni adresse, ni police ; seul import, la feuille du composant en couche « tiers » ; couleurs par les jetons', () => {
    for (const { f, text } of [...FEATURE, ...CANVAS].filter((s) => s.f.endsWith('.css'))) {
      const imports = [...code(text).matchAll(/@import[^;]*;/g)].map((m) => m[0]);
      expect(imports, f).toEqual(f.endsWith('components/diagram/diagram.css') ? ["@import '@xyflow/react/dist/style.css' layer(tiers);"] : []);
      expect(/url\(|@font-face|https?:/.test(code(text)), f).toBe(false);
      expect(/#[0-9a-fA-F]{3,8}\b|rgb\(/.test(code(text)), `${f} : couleur écrite en dur`).toBe(false);
    }
    const styles = readFileSync('src/renderer/jetons.css', 'utf8');
    const tokens = [...styles.matchAll(/^\s*(--diagram-[a-z-]+):/gm)].map((m) => m[1]!);
    // Chaque jeton est défini deux fois : bloc clair, bloc sombre.
    const counts = new Map<string, number>();
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    expect(counts.size).toBe(18);
    for (const [t, n] of counts) expect(n, t).toBe(2);
    for (const { text } of CANVAS.filter((s) => s.f.endsWith('.css'))) for (const m of text.matchAll(/var\((--diagram-[a-z-]+)\)/g)) expect(counts.has(m[1]!) || /^--diagram-(bg|border)$/.test(m[1]!), m[1]).toBe(true);
  });

  it('politique de contenu de la fenêtre : inchangée', () => {
    const html = readFileSync('src/renderer/index.html', 'utf8');
    expect(html).toContain(`content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws://localhost:5173; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"`);
  });

  it('l’écran des schémas n’appelle qu’une liste fermée de méthodes : aucune lecture de tâche', () => {
    const called = new Set<string>();
    for (const { text } of [...FEATURE, ...CANVAS]) for (const m of code(text).matchAll(/call\(\s*'([a-zA-Z]+\.[a-zA-Z]+)'/g)) called.add(m[1]!);
    expect([...called].sort()).toEqual(EXPECTED_CALLS);
    for (const { f, text } of [...FEATURE, ...CANVAS]) expect(/['"]items\.(get|list|search)['"]/.test(code(text)), f).toBe(false);
  });
});

/** Méthodes appelées par l'écran des schémas (tenue à jour à chaque tranche). */
// `items.create` : T2b seulement (créer une tâche depuis une branche, retirable) — un seul chemin de création, jamais une lecture.
// `documents.get` : relance 1 — liste des versions, lue seulement si la dernière version n'est pas un schéma valide (même droit que la lecture du schéma).
// D-687 : modèles de schémas du Studio, sans projet ni tâche.
const EXPECTED_CALLS = ['documents.archiveDiagramTemplate', 'documents.createDiagram', 'documents.createDiagramTemplate', 'documents.exportDiagram', 'documents.exportDiagramPng', 'documents.get', 'documents.listDiagramTemplates', 'documents.listDiagrams', 'documents.readDiagram', 'documents.readDiagramTemplate', 'documents.readVisioFile', 'documents.saveDiagramVersion', 'documents.shareDiagramTemplate', 'documents.updateDiagramTemplate', 'items.create', 'people.list', 'shell.chooseFile', 'shell.chooseSaveTarget'];
