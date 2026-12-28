/**
 * D-751 (UC-06) : une base LibreOffice (.odb) est lue sans LibreOffice, sous Windows et partout ailleurs que sur un Debian 13 avec
 * LibreOffice, dans une fenêtre cachée **en bac à sable** :
 * - dans l'application, à l'écran d'import : choix de la table, colonnes écartées, aperçu, import, retour en arrière ;
 * - l'hôte réel (`src/main/received-file-hosts.ts`), chargé seul : bases saines, abîmées, délai, ni réseau ni fichier.
 * Sous Linux en `root`, Electron tourne avec `--no-sandbox` : la configuration de la fenêtre est vérifiée, pas le bac à sable du
 * système ; hors root et sous Windows, il est actif.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { odbContents } from '../../src/backend/modules/imports/odb-integrated';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { odbModifiee, octetsOdb } from '../helpers/base-odb';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { expectSealed, launchHosts, observe } from './helpers/pages-isolees';

function autreLecteur(): boolean {
  if (process.platform !== 'linux' || !existsSync('/usr/lib/libreoffice')) return false;
  const release = readFileSync('/etc/os-release', 'utf8');
  return /^ID=debian$/m.test(release) && /^VERSION_ID="?13"?$/m.test(release);
}

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const result = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!result.ok) throw new Error(result.error.message); return result.data as T;
  }, [method, params] as const);
}

test('import d’une base LibreOffice sans LibreOffice : table choisie, aperçu, import et retour en arrière', async () => {
  test.skip(autreLecteur(), 'Debian 13 avec LibreOffice : l’autre lecteur répond, joué par imports-odb.spec.ts');
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace ODB');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'odb'));
  await page.getByLabel('Votre nom').fill('Recette fictive');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await observe(app);
  await rubrique(page, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Projet ODB');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  // Rien à installer ni à réessayer : l'écran n'en parle pas.
  await expect(page.getByRole('button', { name: /lecteur ODB/ })).toHaveCount(0);
  await expect(page.getByText(/bases LibreOffice/)).toHaveCount(0);
  const choisir = async (chemin: string) => {
    await app.evaluate(({ dialog }, path) => {
      (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
    }, resolve(chemin));
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  };

  // Base dont les tables sont sur un autre fichier : refus clair, rien n'est écrit.
  await choisir('tests/fixtures/imports/odb/external.odb');
  await expect(page.getByRole('alert').filter({ hasText: 'rangées ailleurs' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel('Table de la base ODB')).toHaveCount(0);

  await choisir('resources/odb/probes/hsqldb.odb');
  const table = page.getByLabel('Table de la base ODB');
  await expect(table).toBeVisible({ timeout: 30_000 });
  await table.selectOption('PEOPLE');
  await expect(page.locator('.imports-columns tr[data-column="NULLABLE"]')).toContainText('Valeur absente', { timeout: 30_000 });
  for (const name of ['ID', 'NULLABLE', 'EMPTY', 'AMOUNT', 'ACTIVE', 'DAY']) await page.getByLabel(`Destination de la colonne « ${name} »`).selectOption('');
  await page.getByLabel('Destination de la colonne « NAME »').selectOption('title');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible({ timeout: 30_000 });
  expect(await api<unknown[]>(page, 'projects.list')).toEqual([]);
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés', { timeout: 30_000 });
  const [projet] = await api<{ id: string }[]>(page, 'projects.list');
  const items = await api<{ title: string }[]>(page, 'items.list', { projectId: projet!.id });
  expect(items.map((i) => i.title).sort()).toEqual(['Élodie fictive', 'Zoë 测试'].sort());
  const [lot] = await api<{ id: string }[]>(page, 'imports.list', { projectId: projet!.id });
  await api(page, 'imports.revert', { id: lot!.id, reason: 'Annulation ODB fictive' });
  expect(await api<unknown[]>(page, 'items.list', { projectId: projet!.id })).toEqual([]);
  await expectSealed(app, 'pos-odb-reader');
  await app.close();
});

/** Lit une base par l'hôte réel : les données de la base entrent en base 64, l'issue ressort en clair. */
async function lire(app: ElectronApplication, contenu: Uint8Array, table: string, limits: object = {}): Promise<{ ok: boolean; reason?: string; error?: string; rows?: (string | null)[][] }> {
  const pris = odbContents(contenu);
  const pieces = pris.engine === 'hsqldb' ? pris.files : { backup: pris.backup };
  const encode = Object.fromEntries(Object.entries(pieces).flatMap(([k, v]) => (v ? [[k, Buffer.from(v).toString('base64')]] : [])));
  return app.evaluate(async (_electron, [engine, encoded, wanted, lim]) => {
    const files = Object.fromEntries(Object.entries(encoded).map(([k, v]) => [k, new Uint8Array(Buffer.from(v, 'base64'))]));
    const hosts = (globalThis as unknown as { __hosts: { readOdbInPage(input: object, limits: object): Promise<{ ok: boolean; reason?: string; value?: { error?: string; json?: Uint8Array } }> } }).__hosts;
    const r = await hosts.readOdbInPage({ table: wanted, excluded: [], engine, ...(engine === 'hsqldb' ? { files } : files) }, lim);
    const lu = r.value?.json ? (JSON.parse(Buffer.from(r.value.json).toString('utf8')) as { rows: { cells: ({ value: string } | null)[] }[] }) : null;
    return { ok: r.ok, reason: r.reason, error: r.value?.error, rows: lu?.rows.map((l) => l.cells.map((c) => c && c.value)) };
  }, [pris.engine, encode, table, limits] as const);
}

test('page isolée : bases lues, fichiers piégés arrêtés, ni réseau ni fichier du poste', async () => {
  test.setTimeout(120_000);
  const app = await launchHosts();
  for (const nom of ['lecteur-ferme', 'lecteur-ouvert', 'lecteur-firebird'] as const) {
    expect(await lire(app, octetsOdb(nom), 'Notes'), nom).toMatchObject({ ok: true, rows: [['2', 'deux'], ['1', 'un'], ['2', 'deux']] });
  }
  expect(await lire(app, odbModifiee('lecteur-ferme', { 'database/data': null }), 'Notes')).toMatchObject({ ok: true, error: 'corrupt' });
  const renderers = () => app.evaluate(({ app: a }) => a.getAppMetrics().filter((m) => m.type === 'Tab').length);
  // Un délai trop court pour toute lecture : la page est arrêtée, son processus aussi.
  expect(await lire(app, octetsOdb('lecteur-ferme'), 'Notes', { timeoutMs: 1 })).toMatchObject({ ok: false, reason: 'timeout' });
  await expect.poll(renderers, { timeout: 10_000 }).toBe(0);
  const sorties = await app.evaluate(async ({ session }) => {
    const out: string[] = [];
    for (const url of ['https://example.com/', 'file:///etc/hostname']) out.push(await session.fromPartition('pos-lecture-odb-isolee', { cache: false }).fetch(url).then(() => 'passé', () => 'refusé'));
    return out;
  });
  expect(sorties).toEqual(['refusé', 'refusé']);
  await expectSealed(app, 'pos-odb-reader');
  await app.close();
});
