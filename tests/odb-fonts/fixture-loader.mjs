/** Isolated loader for the actual TypeScript fixtures, not the ODB product or its OS sandbox.
 * Application imports are explicit doubles. node:fs uses real temporary files.
 * Node's type stripping executes code; it is not a TypeScript type check.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { tmpdir } from 'node:os';
import { stripTypeScriptTypes } from 'node:module';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

export const repositoryRoot = path.resolve(process.env.PROJECT_OS_ODB_FIXTURE_SOURCE_ROOT ??
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
export const runtimePath = path.join(repositoryRoot, 'tests/fixtures/imports/odb/runtime.ts');
export const installationPath = path.join(repositoryRoot, 'tests/fixtures/imports/odb/e2e-installation.ts');
export const systemFonts = '/usr/share/fonts';

export function makeTree() {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'pos-odb-fonts-'));
  const prepared = path.join(root, 'prepared');
  const fonts = path.join(prepared, 'usr/share/fonts');
  const office = path.join(prepared, 'usr/lib/libreoffice');
  const firebird = path.join(prepared, 'etc/firebird/4.0');
  for (const directory of [fonts, office, firebird]) fs.mkdirSync(directory, { recursive: true });
  // Deliberately not a real font: selection tests do not claim font parsing or rendering.
  fs.writeFileSync(path.join(fonts, 'synthetic-data-marker'), 'fixture data only\n');
  fs.writeFileSync(path.join(office, 'synthetic-office-marker'), 'fixture data only\n');
  for (const name of ['plugins.conf', 'fbintl.conf']) fs.writeFileSync(path.join(firebird, name), `closed-test-${name}\n`);
  return { root, prepared, fonts, office, firebird, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

export async function loadRuntime(tree, { prepared = tree.prepared, missingSystemFonts = false } = {}) {
  const calls = [];
  const context = createContext({ process: { platform: process.platform, env: { PROJECT_OS_ODB_TEST_RUNTIME: prepared } }, console });
  const slotDefinitions = Object.freeze([
    { slot: 'fonts', target: '/usr/share/fonts', kind: 'directory' },
    { slot: 'office', target: '/usr/lib/libreoffice', kind: 'directory' },
    { slot: 'fontConfiguration', target: '/etc/fonts', kind: 'directory' },
    { slot: 'firebirdConfiguration', target: '/etc/firebird/4.0', kind: 'directory' },
    { slot: 'passwd', target: '/etc/passwd', kind: 'file' },
  ].map(Object.freeze));
  const fsPort = {};
  for (const name of ['existsSync', 'realpathSync', 'readFileSync', 'writeFileSync', 'unlinkSync']) {
    fsPort[name] = (...args) => {
      calls.push({ operation: name, path: String(args[0]) });
      if (missingSystemFonts && name === 'realpathSync' && args[0] === systemFonts) {
        const error = new Error('synthetic unavailable font directory'); error.code = 'ENOENT'; throw error;
      }
      return fs[name](...args);
    };
  }
  function privateConfiguration(directory) {
    calls.push({ operation: 'privateConfiguration', path: directory });
    fs.mkdirSync(directory, { recursive: true });
    const engine = path.join(directory, 'firebird'); fs.mkdirSync(engine, { recursive: true });
    for (const name of ['plugins.conf', 'fbintl.conf']) fs.writeFileSync(path.join(engine, name), 'placeholder\n');
    const passwd = path.join(directory, 'passwd'); fs.writeFileSync(passwd, 'fixture:x:1000:1000::/work:\n');
    return { firebirdConfiguration: engine, passwd };
  }
  const mocks = {
    'node:fs': fsPort,
    'node:path': path,
    '../../../../src/backend/util/odb-isolation': { ODB_RUNTIME_SLOTS: slotDefinitions },
    '../../../../src/backend/modules/imports/odb': {
      writeOdbPrivateConfiguration: privateConfiguration,
      createOdbReader: (options) => options,
    },
    '../../../../src/backend/util/external-process': { runExternal: () => { throw new Error('OS execution is outside these tests'); } },
  };
  const namespace = await loadModule(fs.readFileSync(runtimePath, 'utf8'), context, mocks);
  let index = 0;
  return { namespace, calls, slotDefinitions, config: () => path.join(tree.root, `configuration-${++index}`) };
}

export async function loadModule(source, context, imports) {
  const module = new SourceTextModule(stripTypeScriptTypes(source, { mode: 'strip' }), { context });
  await module.link(async (specifier) => {
    if (!Object.hasOwn(imports, specifier)) throw new Error(`Unreviewed test import: ${specifier}`);
    const exports = imports[specifier];
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
    }, { context });
  });
  await module.evaluate();
  return module.namespace;
}

export async function installationRuntimeArguments(root, unavailable) {
  const sentinel = new Error('stop before installation or OS access');
  let observed;
  const namespace = await loadModule(fs.readFileSync(installationPath, 'utf8'), createContext({}), {
    'node:fs': fs,
    'node:path': path,
    './runtime': { runtimeForTest: async (...args) => { observed = args; throw sentinel; } },
    '../../../../src/backend/util/odb-isolation': { ODB_RUNTIME_SLOTS: [] },
  });
  try { await namespace.prepareE2eInstallation(root, unavailable); }
  catch (error) { if (error !== sentinel) throw error; }
  if (!observed) throw new Error('Runtime preparation was not requested');
  return observed;
}
