/**
 * SEC-01, chantier CH-78 — garde-fous du canal privilégié sur l'application assemblée (SEC-A-1, SEC-A-3,
 * SEC-A-5, SEC-A-7) :
 * - `PROJECT_OS_DEV_URL` non locale (fichier ou origine distante) refusée : l'interface embarquée est chargée ;
 * - navigations principales et de sous-frames vers des origines non fiables empêchées (`will-navigate`,
 *   `will-redirect`, `will-frame-navigate`, même règle d'origine exacte) ;
 * - `shell.showItemInFolder` confiné (espace ou aperçus produits), `shell.copySecret` borné, sur le vrai pont IPC.
 */
import { expect, test, type Page } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ApiResponse } from '../../src/core/contracts/api';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

async function invoke(page: Page, method: string, params: unknown): Promise<ApiResponse> {
  return page.evaluate(async ([m, p]) => (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never), [method, params] as const);
}

test('PROJECT_OS_DEV_URL non locale refusée : interface embarquée chargée (SEC-A-1)', async () => {
  const saved = process.env['PROJECT_OS_DEV_URL'];
  try {
    for (const bad of ['file:///C:/evil.html', 'https://evil.example:443/pont', 'javascript:alert(1)']) {
      process.env['PROJECT_OS_DEV_URL'] = bad;
      const { app, page } = await launch(sandbox());
      await expect(page).toHaveURL(/index\.html$/, { timeout: 15_000 });
      expect(page.url(), `URL chargée pour ${bad}`).toBe('app://project-os/index.html');
      await app.close();
    }
  } finally {
    if (saved === undefined) delete process.env['PROJECT_OS_DEV_URL'];
    else process.env['PROJECT_OS_DEV_URL'] = saved;
  }
});

test('navigations vers des origines non fiables empêchées (SEC-A-3, SEC-A-4)', async () => {
  const { app, page } = await launch(sandbox());
  await expect(page).toHaveURL(/index\.html$/, { timeout: 15_000 });
  const home = page.url();
  // `about:blank` n'émet pas `will-navigate` (inchangé depuis avant ce chantier ; un document vide n'emporte
  // aucun contenu). Les cibles ci-dessous passent par l'événement et sont refusées.
  for (const target of ['file:///C:/Windows/win.ini', 'https://example.com/']) {
    await page.evaluate((u) => {
      (globalThis as unknown as { location: { href: string } }).location.href = u;
    }, target);
    await page.waitForTimeout(400); // attente voulue : vérification négative : navigation refusée
    expect(page.url(), `navigation vers ${target}`).toBe(home);
  }
  // Sous-frame vers un fichier local : refusée comme la navigation principale (will-frame-navigate).
  await page.evaluate(() => {
    const d = (globalThis as unknown as { document: { createElement(tag: string): { src: string }; body: { appendChild(el: unknown): void } } }).document;
    const f = d.createElement('iframe');
    f.src = 'file:///C:/Windows/win.ini';
    d.body.appendChild(f);
  });
  await page.waitForTimeout(400); // attente voulue : vérification négative : sous-frame refusée
  expect(page.frames().map((f) => f.url())).not.toContain('file:///C:/Windows/win.ini');
  await app.close();
});

test('shell.showItemInFolder confiné et shell.copySecret borné sur le pont IPC (SEC-A-5, SEC-A-7)', async () => {
  const { app, page } = await launch(sandbox());
  await expect(page).toHaveURL(/index\.html$/, { timeout: 15_000 });
  for (const path of ['C:\\Windows\\win.ini', join(tmpdir(), 'evil.pdf')]) {
    const r = await invoke(page, 'shell.showItemInFolder', { path });
    expect(r.ok, `showItemInFolder ${path}`).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('FORBIDDEN');
  }
  const r = await invoke(page, 'shell.copySecret', { secret: 'x'.repeat(5000) });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error.code).toBe('VALIDATION');
  await app.close();
});
