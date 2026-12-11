import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve as resolvePath, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { simpleSheet, xlsbFixture } from '../../scripts/sheetjs/fixtures';
import { exportXlsbValues, type XlsbPort } from '../../src/backend/modules/documents/xlsb';
import * as xlsb from '../../src/backend/modules/documents/xlsb';
import { testEnv, type TestEnv } from '../helpers/backend';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { runExternal } from '../../src/backend/util/external-process';
import { runNodeModule } from '../../src/backend/util/node-process';
import { ZipReader } from '../../src/backend/util/zip';
import { sha256 } from '../../src/backend/util/hash';
import { attr, elements, innerText, parseXml, rootElement, walk, type XmlElement } from '../../src/core/documents/xml';
import { dateStyles, sharedStrings } from '../../src/core/imports/xlsx';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

/**
 * Sonde : sous Windows, créer un lien symbolique demande un droit (mode développeur ou compte administrateur élevé) ; sans
 * lui, EPERM. Les essais qui posent un lien s'ignorent alors avec ce motif (même sonde que `f2-liste-lien-windows`).
 */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
const LIEN_IMPOSSIBLE = `ce poste refuse de créer un lien symbolique (${linkRefusal ?? 'sans objet'} : droit absent sous Windows, ni mode développeur ni administrateur)`;

const converter = process.env.PROJECT_OS_XLSB_TEST_SOFFICE ?? 'soffice';
// Délai de 2 min (5 s avant D-228) : premier lancement de LibreOffice sous Windows (profil créé), même borne que le contrôle
// de version de l'installation. Exigé par la recette Windows qui l'a installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : absent,
// le fichier échoue.
const version = spawnSync(converter, ['--version'], { encoding: 'utf8', timeout: 120_000 });
const available = exigerLibreOffice(version.status === 0 && /LibreOffice/i.test(version.stdout), `${converter} --version : code ${version.status}${version.error ? `, ${version.error.message}` : ''}`);
const root = mkdtempSync(join(tmpdir(), 'xlsb-independent-')), component = join(root, 'component');
const port: XlsbPort = { componentDirectory: component, run: (options) => runNodeModule(options), tempRoot: root };
beforeAll(() => { execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', component]); });
afterAll(() => { rmSync(root, { recursive: true, force: true }); });
const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
const descendants = (e: XmlElement, name: string) => {
  const out: XmlElement[] = [];
  walk(e, child => { if (local(child) === name) out.push(child); }); return out;
};

/** Independent of SheetJS: inspect LibreOffice's XLSX output with the existing ZIP/XML primitives. */
function data(path: string) {
  const zip = ZipReader.open(path);
  try {
    const text = (name: string) => {
      const entry = zip.entries.find(e => e.name === name); return entry ? zip.read(entry).toString('utf8') : undefined;
    };
    const workbook = rootElement(parseXml(text('xl/workbook.xml')!));
    const shared = text('xl/sharedStrings.xml'), strings = shared ? sharedStrings(shared) : [];
    const dateFormats = dateStyles(text('xl/styles.xml')!);
    return {
      date1904: ['true', '1'].includes(attr(descendants(workbook, 'workbookPr')[0]!, 'date1904') ?? 'false'),
      sheets: descendants(workbook, 'sheet').map((sheet, index) => {
        const root = rootElement(parseXml(text(`xl/worksheets/sheet${index + 1}.xml`)!));
        const cells: Record<string, { kind: string; value: string | number | boolean }> = {};
        const dates: string[] = [];
        for (const c of descendants(root, 'c')) {
          const raw = elements(c).find(e => local(e) === 'v');
          if (!raw) continue;
          const kind = attr(c, 't') ?? 'n', value = innerText(raw);
          cells[attr(c, 'r')!] = { kind, value: kind === 's' ? strings[Number(value)]! : kind === 'b' ? value === '1' : kind === 'n' ? Number(value) : value };
          if (dateFormats.has(Number(attr(c, 's') ?? 0))) dates.push(attr(c, 'r')!);
        }
        return { name: attr(sheet, 'name'), state: attr(sheet, 'state') ?? 'visible', cells, dates, merges: descendants(root, 'mergeCell').map(m => attr(m, 'ref')) };
      }),
    };
  } finally { zip.close(); }
}

/**
 * Seule sortie d'erreur admise, exacte, une fois et en tête : `oosplash`, lanceur Linux de LibreOffice, écrit cette ligne
 * avant de démarrer `soffice.bin` quand l'assistant `javaldx` manque à côté de lui (paquet Debian/Ubuntu `ure-java` non
 * installé), quels que soient les fichiers ouverts. Constaté le 2026-10-16 (LibreOffice 24.2.7, Ubuntu 24.04) : `execve` de
 * `program/javaldx` en ENOENT ; même ligne pour un simple CSV, avec ou sans JAVA_TOOL_OPTIONS ; ligne absente une fois
 * `javaldx` (même version) placé à côté du lanceur. Tolérée seulement si `javaldx` manque réellement : toute autre ligne,
 * ou cette ligne avec `javaldx` présent, reste un échec.
 */
const JAVALDX_MISSING = 'Warning: failed to launch javaldx - java may not function correctly\n';
function launcherLacksJavaldx(command: string): boolean {
  if (process.platform !== 'linux') return false;
  const candidates = command.includes(sep) ? [resolvePath(command)] : (process.env.PATH ?? '').split(delimiter).filter(Boolean).map(d => join(d, command));
  for (const candidate of candidates) {
    try { return !existsSync(join(dirname(realpathSync(candidate)), 'javaldx')); } catch { /* emplacement suivant du PATH */ }
  }
  return false;
}

describe('XLSB independent opening (real installed LibreOffice)', () => {
  it.skipIf(!available)('opens product output without repair and matches original structure/types for both date systems', async () => {
    const out = join(root, 'opened'), profile = join(root, 'profile'); mkdirSync(out); mkdirSync(profile);
    const inputs: string[] = [];
    const sourceHashes = new Map<string, string>();
    for (const date1904 of [false, true]) {
      const id = date1904 ? '1904' : '1900';
      const source = xlsbFixture({ date1904 }), original = join(root, `original-${id}.xlsx`);
      writeFileSync(original, source); sourceHashes.set(original, sha256(source)); inputs.push(original);
      const converted = await exportXlsbValues({ source, fileName: 'synthetic.xlsx' }, port);
      const file = join(root, `export-${id}.xlsb`); writeFileSync(file, converted.bytes); inputs.push(file);
    }
    const run = await runExternal({ executable: converter, args: [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--nologo', '--nodefault', '--norestore', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', out, ...inputs], timeoutMs: 75_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384 });
    expect(run).toMatchObject({ code: 0, timedOut: false, outputExceeded: false });
    const javaldxLine = launcherLacksJavaldx(converter) && run.stderr.startsWith(JAVALDX_MISSING);
    expect(javaldxLine ? run.stderr.slice(JAVALDX_MISSING.length) : run.stderr).toBe(''); expect(run.stdout).not.toMatch(/repair|répar|error|failed/i);
    for (const date1904 of [false, true]) {
      const id = date1904 ? '1904' : '1900';
      const original = data(join(out, `original-${id}.xlsx`));
      const exported = data(join(out, `export-${id}.xlsx`));
      expect(exported).toEqual(original);
      expect(exported.date1904).toBe(date1904);
      expect(exported.sheets.map(s => [s.name, s.state])).toEqual([['Données fictives', 'visible'], ['Feuille 2 α', 'hidden']]);
      expect(exported.sheets[0]!.merges).toEqual(['C1:D1']);
      expect(exported.sheets[0]!.dates).toEqual(['B5']);
      expect(exported.sheets[0]!.cells['A1']).toEqual({ kind: 's', value: 'é 漢字 🙂\nDeuxième ligne' });
      expect(exported.sheets[0]!.cells['B1']).toEqual({ kind: 's', value: '=2+2' });
      expect(exported.sheets[0]!.cells['A3']).toEqual({ kind: 'n', value: 42 });
      expect(exported.sheets[0]!.cells['C3']).toEqual({ kind: 'b', value: true });
      expect(exported.sheets[0]!.cells['D3']).toEqual({ kind: 'b', value: false });
      expect(exported.sheets[0]!.cells['B5']).toEqual({ kind: 'n', value: date1904 ? 44846.5 : 46308.5 });
      expect(exported.sheets[0]!.cells['D5']).toEqual({ kind: 's', value: '000012345678901234567890' });
      expect(exported.sheets[0]!.cells['B2']).toBeUndefined();
      expect(exported.sheets[1]!.cells['A3']).toEqual({ kind: 's', value: '  espaces  ' });
    }
    for (const [path, hash] of sourceHashes) expect(sha256(readFileSync(path))).toBe(hash);
    console.log(`XLSB independent opener: ${version.stdout.trim()}; four real conversions; both date systems, data, types, addresses, sheet order/visibility, merges preserved; no repair or source mutation; stderr ${javaldxLine ? 'empty apart from the launcher line on the javaldx helper absent next to the launcher' : 'empty'}.`);
  }, 90_000);
});

describe('XLSB real backend API and atomic publication', () => {
  let env: TestEnv, app: BackendApp, projectId: string;
  let pause: (() => Promise<void>) | undefined;
  // Capture the real function before spying: only component location/timing is injected, not conversion data.
  const convert = exportXlsbValues;
  beforeEach(async () => {
    env = testEnv(); app = env.makeApp(); pause = undefined;
    vi.spyOn(xlsb, 'exportXlsbValues').mockImplementation(async input => {
      try { return await convert(input, port); }
      finally { if (pause) await pause(); }
    });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'workspace'), name: 'Export XLSB fictif' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Projet XLSB fictif', code: 'XB', methodKey: NOTE_METHOD_KEY })).id;
  });
  afterEach(() => { vi.restoreAllMocks(); env.cleanup(); });
  const importDocument = async (bytes = xlsbFixture()) => {
    const sourcePath = join(env.root, 'source.xlsx'); writeFileSync(sourcePath, bytes);
    return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title: 'Classeur fictif' });
  };
  const params = (documentId: string, name = 'result.xlsb') => ({ documentId, format: 'xlsb' as const, acknowledgeLosses: true, targetPath: join(env.root, name) });
  async function heldExport(documentId: string, change: () => Promise<void>, options: { targetPath?: string; overwrite?: boolean } = {}) {
    let ready: (() => void) | undefined, resume: (() => void) | undefined;
    const started = new Promise<void>(resolve => { ready = resolve; });
    const gate = new Promise<void>(resolve => { resume = resolve; });
    pause = async () => { ready!(); await gate; };
    const p = { ...params(documentId), ...options };
    const pending = app.call('documents.exportOfficeFile', p).then(value => ({ value }), error => ({ error }));
    await started;
    try { await change(); } finally { resume!(); }
    return { result: await pending, path: p.targetPath };
  }
  it('exports a real XLSB with explicit loss acknowledgement, original/version immutable and overwrite separate', async () => {
    const document = await importDocument(), p = params(document.item.id);
    const original = readFileSync(document.versions[0]!.absolutePath);
    await expect(app.call('documents.exportOfficeFile', { ...p, acknowledgeLosses: false })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(p.targetPath)).toBe(false);
    const exported = await app.call('documents.exportOfficeFile', { ...p, versionId: document.versions[0]!.id });
    expect(exported).toMatchObject({ version: 1, converter: 'SheetJS CE 0.20.3', replaced: false });
    expect(exported.warnings?.join(' ')).toContain('formules');
    const bytes = readFileSync(exported.path), zip = ZipReader.fromBytes(bytes);
    expect(zip.entries.map(entry => entry.name)).toContain('xl/workbook.bin'); zip.close();
    expect(exported.sha256).toBe(sha256(bytes));
    await expect(app.call('documents.exportOfficeFile', p)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(p.targetPath)).toEqual(bytes);
    expect((await app.call('documents.exportOfficeFile', { ...p, overwrite: true })).replaced).toBe(true);
    expect(readFileSync(document.versions[0]!.absolutePath)).toEqual(original);
    expect((await app.call('documents.get', { documentId: document.item.id })).versions).toHaveLength(1);
  });
  it('refuses formulas without replacing an existing destination or changing any source', async () => {
    const document = await importDocument(xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><f>1+1</f><v>2</v></c>') }));
    const p = params(document.item.id); writeFileSync(p.targetPath, 'original destination');
    const original = readFileSync(document.versions[0]!.absolutePath);
    await expect(app.call('documents.exportOfficeFile', { ...p, overwrite: true })).rejects.toThrow('formules');
    expect(readFileSync(p.targetPath, 'utf8')).toBe('original destination');
    expect(readFileSync(document.versions[0]!.absolutePath)).toEqual(original);
  });
  it.skipIf(linkRefusal !== null)(`refuses workspace destinations, wrong extensions and dangling links; replaces an external link without following it${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const document = await importDocument(), p = params(document.item.id), outside = join(env.root, 'outside');
    writeFileSync(outside, 'unchanged'); const link = join(env.root, 'link.xlsb'); symlinkSync(outside, link);
    const inside = join(env.workspacesDir, 'workspace', 'inside.xlsb'); writeFileSync(inside, 'inside');
    const insideLink = join(env.root, 'inside-link.xlsb'); symlinkSync(inside, insideLink);
    for (const targetPath of [inside, join(env.root, 'bad.xlsx'), insideLink]) {
      await expect(app.call('documents.exportOfficeFile', { ...p, targetPath, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    const dangling = join(env.root, 'dangling.xlsb'); symlinkSync(join(env.root, 'missing'), dangling);
    await expect(app.call('documents.exportOfficeFile', { ...p, targetPath: dangling, overwrite: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('documents.exportOfficeFile', { ...p, targetPath: link, overwrite: true })).resolves.toMatchObject({ replaced: true });
    expect(lstatSync(link).isSymbolicLink()).toBe(false);
    expect(readFileSync(outside, 'utf8')).toBe('unchanged');
    expect(readFileSync(inside, 'utf8')).toBe('inside');
  });
  it('checks object read permission: reader may export, account without rights cannot', async () => {
    const document = await importDocument(), p = params(document.item.id);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lecture XLSB' });
    const role = await app.call('access.createRole', { name: 'Lecture seule XLSB', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'workspace' } });
    const denied = await app.call('access.createAccount', { name: 'Sans droits XLSB' });
    await app.call('access.selectAccount', { accountId: reader.id });
    await expect(app.call('documents.exportOfficeFile', p)).resolves.toMatchObject({ version: 1 });
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('access.selectAccount', { accountId: denied.id });
    const count = vi.mocked(xlsb.exportXlsbValues).mock.calls.length;
    await expect(app.call('documents.exportOfficeFile', params(document.item.id, 'denied.xlsb'))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(vi.mocked(xlsb.exportXlsbValues).mock.calls).toHaveLength(count);
    expect(existsSync(join(env.root, 'denied.xlsb'))).toBe(false);
  });
  it('rechecks permissions after conversion even if the same actor is selected again', async () => {
    const document = await importDocument();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lecture révoquée' });
    const role = await app.call('access.createRole', { name: 'Lecture temporaire', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    const assignment = await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: reader.id });
    const result = await heldExport(document.item.id, async () => {
      await app.call('access.selectAccount', { accountId: owner.id });
      await app.call('access.unassign', { id: assignment.id });
      await app.call('access.selectAccount', { accountId: reader.id });
    });
    expect(result.result).toMatchObject({ error: { code: 'FORBIDDEN' } }); expect(existsSync(result.path)).toBe(false);
  });
  it('refuses actor changes after conversion', async () => {
    const document = await importDocument(); await app.call('access.enableTeam', { confirm: true });
    const other = await app.call('access.createAccount', { name: 'Autre compte' });
    const result = await heldExport(document.item.id, async () => { await app.call('access.selectAccount', { accountId: other.id }); });
    expect(result.result).toMatchObject({ error: { code: 'FORBIDDEN' } }); expect(existsSync(result.path)).toBe(false);
  });
  it('refuses a closed workspace after conversion', async () => {
    const document = await importDocument();
    const result = await heldExport(document.item.id, async () => { await app.call('workspace.close', {}); });
    expect(result.result).toMatchObject({ error: { code: 'FORBIDDEN' } }); expect(existsSync(result.path)).toBe(false);
  });
  it('rechecks the actor before returning a failed conversion diagnostic', async () => {
    const document = await importDocument(xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><f>1+1</f><v>2</v></c>') }));
    await app.call('access.enableTeam', { confirm: true });
    const other = await app.call('access.createAccount', { name: 'Sans accès au diagnostic' });
    const result = await heldExport(document.item.id, async () => { await app.call('access.selectAccount', { accountId: other.id }); });
    expect(result.result).toMatchObject({ error: { code: 'FORBIDDEN' } });
    expect(result.result).not.toHaveProperty('value'); expect(existsSync(result.path)).toBe(false);
  });
  it('refuses changed source bytes and preserves the destination', async () => {
    const document = await importDocument(), destination = join(env.root, 'existing.xlsb'); writeFileSync(destination, 'keep');
    const result = await heldExport(document.item.id, async () => {
      chmodSync(document.versions[0]!.absolutePath, 0o600);
      writeFileSync(document.versions[0]!.absolutePath, 'modified source');
    }, { targetPath: destination, overwrite: true });
    expect(result.result).toHaveProperty('error'); expect(readFileSync(destination, 'utf8')).toBe('keep');
  });
  it('binds source bytes to the recorded version hash even if size and cached modification time match', async () => {
    const original = xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><v>42</v></c>') });
    // DEFLATE length varies with the value: deliberately choose a different valid value with the same ZIP size.
    const replacement = Array.from({ length: 50 }, (_, i) => xlsbFixture({ sheets: 1, sheet: simpleSheet(`<c r="A1"><v>${i + 43}</v></c>`) }))
      .find(bytes => bytes.length === original.length)!;
    expect(replacement).toBeDefined();
    expect(replacement.length).toBe(original.length); expect(sha256(replacement)).not.toBe(sha256(original));
    const document = await importDocument(original), path = document.versions[0]!.absolutePath;
    const fixedTime = new Date('2000-01-01T00:00:00Z');
    chmodSync(path, 0o600); utimesSync(path, fixedTime, fixedTime);
    expect((await app.call('documents.get', { documentId: document.item.id })).versions[0]!.intact).toBe(true);
    const before = statSync(path);
    writeFileSync(path, replacement); utimesSync(path, fixedTime, fixedTime);
    expect(statSync(path).mtimeMs).toBe(before.mtimeMs); expect(statSync(path).size).toBe(before.size);
    // DocumentService no longer trusts size/mtime for a file changed seconds ago (docs-sha-cache): the version is shown
    // altered; export must still compare the recorded SHA independently.
    expect((await app.call('documents.get', { documentId: document.item.id })).versions[0]!.intact).toBe(false);
    const p = params(document.item.id); writeFileSync(p.targetPath, 'keep destination');
    await expect(app.call('documents.exportOfficeFile', { ...p, overwrite: true })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(vi.mocked(xlsb.exportXlsbValues)).not.toHaveBeenCalled();
    expect(readFileSync(p.targetPath, 'utf8')).toBe('keep destination');
  });
  it('refuses a destination created during conversion even when overwrite was set for an initially absent file', async (context) => {
    // Le dernier temps de l'essai pose un lien symbolique : impossible sans le droit (voir la sonde), l'essai le dit.
    if (linkRefusal !== null) context.skip(LIEN_IMPOSSIBLE);
    const document = await importDocument();
    const result = await heldExport(document.item.id, async () => { writeFileSync(join(env.root, 'result.xlsb'), 'late file'); });
    expect(result.result).toMatchObject({ error: { code: 'CONFLICT' } }); expect(readFileSync(result.path, 'utf8')).toBe('late file');
    const late = join(env.root, 'late-confirmed.xlsb');
    const confirmed = await heldExport(document.item.id, async () => { writeFileSync(late, 'unseen late file'); }, { targetPath: late, overwrite: true });
    expect(confirmed.result).toMatchObject({ error: { code: 'CONFLICT' } }); expect(readFileSync(late, 'utf8')).toBe('unseen late file');
    const sentinel = join(env.root, 'sentinel'); writeFileSync(sentinel, 'keep link target');
    const linked = await heldExport(document.item.id, async () => { symlinkSync(sentinel, join(env.root, 'later-link.xlsb')); }, { targetPath: join(env.root, 'later-link.xlsb'), overwrite: true });
    expect(linked.result).toMatchObject({ error: { code: 'CONFLICT' } }); expect(readFileSync(sentinel, 'utf8')).toBe('keep link target');
    expect(lstatSync(linked.path).isSymbolicLink()).toBe(true);
  });
});
