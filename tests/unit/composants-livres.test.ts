/**
 * EFC-06 et EFC-13 (audit du 21/12/2026) : liste CycloneDX des composants livrés et avis de licence complets, écrits par
 * `scripts/build.mjs` (`scripts/composants-livres.mjs`). Les versions que le dépôt recopie d'un binaire (Node et Chromium
 * d'Electron, SQLite, NSIS) sont relues dans ce binaire ou cet outil : une montée oubliée rend l'essai rouge.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3-multiple-ciphers';
import {
  NODE_VERSION,
  NSIS_VERSION,
  SQLITE3MC_VERSION,
  SQLITE_VERSION,
  componentsList,
  componentsListProblems,
  declaredPaths,
  nativeNotices,
  type BundledPackage,
  type CycloneDxComponent,
} from '../../scripts/composants-livres.mjs';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { shippedClosure } from '../../scripts/licences-lib.mjs';
import { CHROMIUM_VERSION } from '../../scripts/prepare-sources-tierces.mjs';
import { shippedComponents } from '../../src/backend/app/shipped-components';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const root = join(__dirname, '..', '..');
const stamp = { commit: 'abcdef123', dirty: false, builtAt: '2026-12-22T10:00:00Z' };
const closure = [...(shippedClosure(root) as Map<string, BundledPackage>).values()].filter((e) => e.dir);
const list = (over: Partial<Parameters<typeof componentsList>[0]> = {}) => componentsList({ version: '9.9.9', stamp, bundled: closure, ...over });
const named = (components: CycloneDxComponent[], name: string) => components.find((c) => c.name === name);
const licence = (c: CycloneDxComponent | undefined) => c?.licenses?.map((l) => ('expression' in l ? l.expression : l.license.name)).join();

describe('liste CycloneDX des composants livrés', () => {
  it('valide, avec une version et une licence pour chaque composant', () => {
    const l = list();
    expect(componentsListProblems(l)).toEqual([]);
    expect(l).toMatchObject({ bomFormat: 'CycloneDX', specVersion: '1.6', metadata: { timestamp: stamp.builtAt, component: { name: 'Project OS', version: '9.9.9' } } });
  });

  it('contient les paquets npm livrés et les composants hors npm', () => {
    const { components } = list();
    for (const name of ['react', 'pdfjs-dist', 'lexical', 'imapflow', 'electron', 'sherpa-onnx-win-x64']) expect(named(components, name)?.purl, name).toMatch(/^pkg:npm\//);
    expect(named(components, '@svar-ui/react-gantt')?.purl).toMatch(/^pkg:npm\/%40svar-ui\/react-gantt@/);
    expect(named(components, 'react')?.hashes?.[0]).toMatchObject({ alg: 'SHA-512', content: expect.stringMatching(/^[0-9a-f]{128}$/) as string });
    for (const name of ['Chromium', 'Node.js', 'FFmpeg', 'SQLite', 'Eclipse Temurin (OpenJDK)', 'mpxj', 'jackcess', 'SheetJS Community Edition', 'onenote_parser', 'ONNX Runtime', 'Silero VAD']) expect(named(components, name), name).toBeDefined();
    expect(named(components, 'onenote_parser')?.components?.length).toBeGreaterThan(40);
    expect(named(components, 'ONNX Runtime')?.components?.map((c) => c.name)).toEqual(expect.arrayContaining(['protobuf', 'abseil-cpp', 'flatbuffers']));
  });

  it('dit sans détour les licences à obligations (LGPL, MPL)', () => {
    const { components } = list();
    expect(licence(named(components, 'mpxj'))).toBe('LGPL-2.1-or-later');
    expect(licence(named(components, 'onenote_parser'))).toBe('MPL-2.0');
  });

  it('ni LibreOffice ni eSpeak NG (choix du propriétaire du 2026-12-22) : aucun composant sous GPL sans exception', () => {
    const { components } = list({ complet: true });
    const all = components.flatMap((c) => [c, ...(c.components ?? [])]);
    expect(all.filter((c) => /libreoffice|\bespeak|piper/i.test(c.name)).map((c) => c.name)).toEqual([]);
    expect(all.filter((c) => /\bGPL-/.test(licence(c)?.replace(/GPL-2\.0-only WITH Classpath-exception-2\.0/, '') ?? '')).map((c) => c.name)).toEqual([]);
    expect(nativeNotices({ complet: true })).not.toMatch(/\bespeak|GNU GENERAL PUBLIC LICENSE\s+Version 3/i);
  });

  it('modèle de transcription déclaré dans l’installateur complet seulement', () => {
    const model = 'resources/engine/models/whisper-small';
    expect(declaredPaths(list())).not.toContain(model);
    expect(declaredPaths(list({ complet: true }))).toContain(model);
  });

  it('même construction, même liste ; autre construction, autre identifiant', () => {
    expect(JSON.stringify(list())).toBe(JSON.stringify(list()));
    expect(list({ stamp: { ...stamp, commit: 'fedcba321' } }).serialNumber).not.toBe(list().serialNumber);
  });

  it('refuse un paquet installé à une autre version que package-lock.json', () => {
    const bundled = closure.map((e) => (e.name === 'react' ? { ...e, version: '0.0.1' } : e));
    expect(() => list({ bundled })).toThrow(/react : 0\.0\.1 installé/);
  });

  it('signale un composant sans version ni licence, et un repère en double', () => {
    const l = list();
    const { version: _version, licenses: _licenses, ...bare } = l.components[0]!;
    expect(componentsListProblems({ ...l, components: [bare, bare] })).toEqual([
      'composants.cdx.json : Chromium sans version ou sans licence.',
      'composants.cdx.json : Chromium sans version ou sans licence.',
      `composants.cdx.json : repère absent ou en double (${bare['bom-ref']}).`,
    ]);
  });
});

describe('versions recopiées de binaires', () => {
  const electron = join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
  it.skipIf(!existsSync(electron))('Chromium et Node : ceux d’Electron installé', () => {
    const r = spawnSync(electron, ['-p', 'JSON.stringify([process.versions.chrome, process.versions.node])'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' });
    expect(JSON.parse(r.stdout)).toEqual([CHROMIUM_VERSION, NODE_VERSION]);
  });

  it('SQLite et SQLite3 Multiple Ciphers : ceux du module livré', () => {
    const db = new Database(':memory:');
    try {
      expect(db.prepare('select sqlite_version() as v').get()).toEqual({ v: SQLITE_VERSION });
      expect(JSON.stringify(db.prepare('select sqlite3mc_version() as v').get())).toContain(SQLITE3MC_VERSION);
    } finally {
      db.close();
    }
  });

  it('NSIS : celui d’electron-builder', () => {
    expect(readFileSync(join(root, 'node_modules/app-builder-lib/out/toolsets/windows.js'), 'utf8')).toContain(`"nsis-${NSIS_VERSION}"`);
  });
});

describe('avis de licence des composants natifs', () => {
  it('donne le texte de chaque licence absente des paquets livrés', () => {
    const text = nativeNotices();
    expect(text).toMatch(/koffi 3\.\d+\.\d+ — MIT[\s\S]*Niels Martignène/);
    for (const t of ['Copyright (c) Microsoft Corporation', 'Silero Team', 'Ulrich Telle', 'Apache License', 'Mozilla Public License', 'Mark Borgerding', 'Daniel Müllner', 'Niels Lohmann', 'protocolbuffers/protobuf']) expect(text, t).toContain(t);
    expect(text).not.toContain('OpenAI');
    expect(nativeNotices({ complet: true })).toContain('OpenAI');
  });
});

describe('lecture par l’Aide (app.components)', () => {
  const folder = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'logiciels-libres-'));
    dirs.push(dir);
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return dir;
  };

  it('installée : resources/ d’abord, sinon à côté de la partie locale', () => {
    const resources = folder({ 'composants.cdx.json': JSON.stringify(list()), 'THIRD_PARTY_NOTICES.txt': 'avis' });
    const dist = folder({ 'LOGICIELS-LIBRES.txt': 'sources', 'THIRD_PARTY_NOTICES.txt': 'autre' });
    const r = shippedComponents([resources, dist]);
    expect(r).toMatchObject({ freeSoftware: 'sources', notices: 'avis' });
    expect(r?.components.find((c) => c.name === 'react')).toMatchObject({ license: 'MIT', role: null, parts: 0 });
    expect(r?.components.find((c) => c.name === 'onenote_parser')).toMatchObject({ license: 'MPL-2.0', role: expect.stringContaining('OneNote') as string, parts: expect.any(Number) as number, note: expect.stringContaining('construction') as string });
    expect(r?.components.find((c) => c.name.startsWith('Dictionnaire anglais'))?.license).toBe('SCOWL');
  });

  it('les fichiers d’un modèle ne sont pas comptés comme des composants', () => {
    const dir = folder({ 'composants.cdx.json': JSON.stringify(list({ complet: true })), 'THIRD_PARTY_NOTICES.txt': 'avis', 'LOGICIELS-LIBRES.txt': 'sources' });
    expect(shippedComponents([dir])?.components.find((c) => c.name.startsWith('Whisper'))).toMatchObject({ parts: 0, note: null });
  });

  it('un fichier manque : rien, jamais une liste partielle', () => {
    expect(shippedComponents([folder({ 'composants.cdx.json': JSON.stringify(list()) })])).toBeNull();
  });
});
