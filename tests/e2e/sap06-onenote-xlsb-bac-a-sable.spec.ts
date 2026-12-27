/**
 * SAP-06 (audit du 21/12/2026), suite — sections OneNote et export XLSB lus dans des fenêtres cachées **en bac à sable** :
 * - dans l'application assemblée, un export XLSB passe par la page isolée : aucun processus utilitaire, aucun dossier de travail,
 *   fenêtre détruite ; sous Windows, l'import d'une section OneNote aussi (sous Linux, l'application emploie le binaire natif
 *   confiné par Bubblewrap) ;
 * - les hôtes réels (`src/main/received-file-hosts.ts`), chargés dans un Electron sans le reste de l'application : fichiers sains,
 *   module qui boucle, qui piège, qui déclare un import, mémoire au-delà du plafond, code non reconnu, sorties refusées.
 * Sous Linux en `root` (essais Cloud), Electron tourne avec `--no-sandbox` : la configuration de la fenêtre est vérifiée, pas le
 * bac à sable du système (limite écrite) ; hors root, il est actif.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { sha256 } from '../../src/backend/util/hash';
import { ZipReader } from '../../src/backend/util/zip';
import { xlsbFixture } from '../../scripts/sheetjs/fixtures';
import { noteMethod } from '../fixtures/documents/method';
import { fakeModule, LOOP_FOREVER, UNREACHABLE } from '../helpers/module-one-fabrique';
import { launch, sandbox } from './app';
import { expectSealed, launchHosts, observe } from './helpers/pages-isolees';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('SAP-06 — dans l’application, l’export XLSB (et la section OneNote sous Windows) passe par une page en bac à sable', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Lecture');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Lecture'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet fictif', code: 'PF', methodKey: 'test.documents' });
  await observe(app);

  const sourcePath = join(s.root, 'source.xlsx');
  const targetPath = join(s.root, 'copie.xlsb');
  writeFileSync(sourcePath, xlsbFixture());
  const document = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath, title: 'Classeur' });
  const work = () => readdirSync(tmpdir()).filter((name) => name.startsWith('project-os-xlsb-') || name.startsWith('project-os-one-wasm-'));
  const before = work();
  await api(page, 'documents.exportOfficeFile', { documentId: document.item.id, targetPath, format: 'xlsb', acknowledgeLosses: true });
  const zip = ZipReader.fromBytes(readFileSync(targetPath));
  expect(zip.entries.map((e) => e.name)).toContain('xl/workbook.bin');
  zip.close();
  await expectSealed(app, 'pos-sealed-modules');

  if (process.platform === 'win32' && existsSync('build/one/win32-x64/manifest.json')) {
    await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: resolve('tests/fixtures/formats/one/probe.one'), title: 'Section' });
    await expectSealed(app, 'pos-one-reader');
  }
  expect(work()).toEqual(before);

  // Fenêtre fermée pendant une lecture : la page cachée ne retient pas l'application (page privée de son entrée, elle attendrait 30 s).
  await app.evaluate(({ app: a }) => {
    const g = globalThis as unknown as { __waiting: boolean };
    a.once('browser-window-created', (_e, win) => {
      win.webContents.send = () => { g.__waiting = true; };
    });
  });
  void api(page, 'documents.exportOfficeFile', { documentId: document.item.id, targetPath: join(s.root, 'autre.xlsb'), format: 'xlsb', acknowledgeLosses: true }).catch(() => undefined);
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { __waiting?: boolean }).__waiting)).toBe(true);
  const exited = new Promise<void>((done) => app.process().once('exit', () => done()));
  const asked = Date.now();
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().startsWith('app:')) setImmediate(() => w.destroy());
  });
  await exited;
  expect(Date.now() - asked).toBeLessThan(15_000);
  expect(existsSync(join(s.root, 'autre.xlsb'))).toBe(false);
});

type Outcome = { ok: boolean; reason?: string; code?: number; error?: string; output?: string };
type Hosts = Record<'readOneInPage' | 'convertXlsbInPage', (input: Record<string, unknown>, limits?: object) => Promise<{ ok: boolean; reason?: string; value?: Record<string, unknown> }>>;

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const call = (app: ElectronApplication, host: keyof Hosts, bytes: Record<string, Uint8Array>, plain: Record<string, string> = {}, limits: object = {}): Promise<Outcome> =>
  app.evaluate(
    async (_electron, [name, encoded, other, lim]) => {
      const input: Record<string, unknown> = { ...other };
      for (const [k, v] of Object.entries(encoded)) input[k] = new Uint8Array(Buffer.from(v, 'base64'));
      const r = await (globalThis as unknown as { __hosts: Hosts }).__hosts[name](input, lim);
      const out = (r.value?.output ?? r.value?.bytes) as Uint8Array | undefined;
      return { ok: r.ok, reason: r.reason, code: r.value?.code as number, error: r.value?.error as string, output: out ? Buffer.from(out).toString('base64') : undefined };
    },
    [host, Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, b64(v)])), plain, limits] as const,
  );
const text = (o: Outcome) => Buffer.from(o.output ?? '', 'base64').toString('utf8');

test('SAP-06 — hôtes isolés : fichiers piégés arrêtés, processus tué, rien ne sort', async () => {
  test.setTimeout(120_000);
  const app = await launchHosts();
  const one = (module: Uint8Array, limits: object = {}) => call(app, 'readOneInPage', { module, input: Buffer.from('x') }, { mode: '--read-section' }, limits);
  /** Processus de rendu de l'application en ce moment. */
  const renderers = () => app.evaluate(({ app: a }) => a.getAppMetrics().filter((m) => m.type === 'Tab').length);

  // Module qui piège : code d'échec, aucun texte. Module qui déclare un import : refusé avant d'être instancié.
  expect(await one(fakeModule({ read: UNREACHABLE }))).toMatchObject({ ok: true, code: 70, output: '' });
  expect(await one(fakeModule({ imports: 1 }))).toMatchObject({ ok: true, code: 71, output: '' });
  // Module qui boucle : arrêté au délai, et son processus, encore occupé, ne survit pas.
  const started = Date.now();
  expect(await one(fakeModule({ read: LOOP_FOREVER }), { timeoutMs: 3_000 })).toMatchObject({ ok: false, reason: 'timeout' });
  expect(Date.now() - started).toBeLessThan(10_000);
  await expect.poll(renderers, { timeout: 10_000 }).toBe(0);
  // Mémoire au-delà du plafond (abaissé pour l'essai) : arrêté bien avant le délai.
  expect(await one(fakeModule({ read: LOOP_FOREVER }), { timeoutMs: 30_000, maxMemoryBytes: 1024 * 1024 })).toMatchObject({ ok: false, reason: 'memory' });
  await expect.poll(renderers, { timeout: 10_000 }).toBe(0);

  // Conversion XLSB : le code n'est servi que s'il porte les empreintes de l'application ; un classeur illisible rend un code fermé.
  const engine = readFileSync('build/sheetjs/xlsx.mjs');
  const worker = readFileSync('build/sheetjs/worker.mjs');
  expect(await call(app, 'convertXlsbInPage', { engine, worker: Buffer.from('export const convert = () => ({})'), source: xlsbFixture() })).toMatchObject({ ok: false, reason: 'stopped' });
  expect(await call(app, 'convertXlsbInPage', { engine, worker, source: Buffer.from(xlsbFixture()).subarray(0, 400) })).toMatchObject({ ok: true, error: 'INVALID_WORKBOOK' });
  const good = await call(app, 'convertXlsbInPage', { engine, worker, source: xlsbFixture() });
  expect(good.ok).toBe(true);
  // Mêmes octets que la même conversion sous Node (celle des essais unitaires).
  const component = (await import(`file://${resolve('build/sheetjs/worker.mjs').replace(/\\/g, '/')}`)) as { convert(b: Uint8Array): { bytes: Uint8Array } };
  expect(sha256(Buffer.from(good.output!, 'base64'))).toBe(sha256(component.convert(new Uint8Array(xlsbFixture())).bytes));

  // Sessions dédiées : ni Internet ni fichier du poste.
  const exits = await app.evaluate(async ({ session }) => {
    const out: string[] = [];
    for (const partition of ['pos-lecture-onenote-isolee', 'pos-export-xlsb-isole']) {
      for (const url of ['https://example.com/', 'file:///etc/hostname']) {
        out.push(await session.fromPartition(partition, { cache: false }).fetch(url).then(() => 'passé', () => 'refusé'));
      }
    }
    return out;
  });
  expect(exits).toEqual(['refusé', 'refusé', 'refusé', 'refusé']);
  await expectSealed(app, 'pos-one-reader');
  await expectSealed(app, 'pos-sealed-modules');
  await app.close();
});

const reader = 'build/one/win32-x64/project-os-one.wasm';
test('SAP-06 — vrai lecteur OneNote dans la page isolée : mêmes textes et mêmes refus que les attendus', async () => {
  test.skip(!existsSync(reader), `module OneNote WebAssembly non préparé (${reader}) : node scripts/one/build.mjs --target wasm`);
  const app = await launchHosts();
  const module = readFileSync(reader);
  const capabilities = await call(app, 'readOneInPage', { module, input: Buffer.alloc(0) }, { mode: '--capabilities' });
  expect(capabilities.code).toBe(0);
  expect(JSON.parse(text(capabilities))).toMatchObject({ ok: true, osLimits: { kind: 'wasm-memory' } });
  for (const name of ['probe', 'multipage', 'page-levels', 'table', 'unsupported-ink', 'unsupported-unknown', 'unsupported-warning']) {
    const base = join('tests/fixtures/formats/one', name);
    const expected = JSON.parse(readFileSync(`${base}.expected.json`, 'utf8')) as { ok: boolean };
    const r = await call(app, 'readOneInPage', { module, input: readFileSync(`${base}.one`) }, { mode: '--read-section' });
    expect(r.code, name).toBe(expected.ok ? 0 : 2);
    expect(JSON.parse(text(r)), name).toEqual(expected);
  }
  await app.close();
});
