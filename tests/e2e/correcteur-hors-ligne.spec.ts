/**
 * Correcteur orthographique sans connexion sortante (constat d'audit SEC-03, 2026-12-11).
 *
 * Les dictionnaires livrés (`resources/dictionaries`) sont recopiés dans `<userData>/Dictionaries` avant toute fenêtre ;
 * l'adresse de téléchargement de Chromium pointe sur ce dossier local ; les langues sont le français puis l'anglais.
 * Le correcteur reconnaît alors une faute française et propose la bonne forme, ce qui prouve que le dictionnaire livré
 * est chargé (sans lui, aucune suggestion). L'absence de toute requête vers redirector.gvt1.com a été relevée par le
 * journal réseau de Chromium (`--log-net-log`), avant et après la correction : voir docs/securite/CORRECTEUR_HORS_LIGNE.md.
 */
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('dictionnaires livrés en place, langues fixées, faute française reconnue sans téléchargement', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    // Dossier des réglages réel (en empaqueté, celui du profil simulé, CH-88).
    const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
    expect(existsSync(join(userData, 'Dictionaries', 'fr-FR-3-0.bdic'))).toBe(true);
    expect(existsSync(join(userData, 'Dictionaries', 'en-US-10-1.bdic'))).toBe(true);
    const languages = await app.evaluate(({ session }) => session.defaultSession.getSpellCheckerLanguages());
    expect(languages).toEqual(['fr', 'en-US']);

    // Le menu contextuel natif rend le mot fautif et les suggestions du dictionnaire chargé.
    await app.evaluate(({ BrowserWindow, Menu }) => {
      // Le menu du système resterait ouvert par-dessus les clics suivants (D-1297 l'essaie à part).
      Menu.prototype.popup = () => undefined;
      const wc = BrowserWindow.getAllWindows()[0]!.webContents;
      (globalThis as { __posSpell?: unknown[] }).__posSpell = [];
      wc.on('context-menu', (_e, params) => {
        (globalThis as { __posSpell?: unknown[] }).__posSpell!.push({ word: params.misspelledWord, suggestions: params.dictionarySuggestions });
      });
    });
    await page.evaluate(() => {
      type El = { id: string; style: { cssText: string } };
      const doc = (globalThis as unknown as { document: { createElement(t: string): El; body: { appendChild(e: El): void } } }).document;
      const area = doc.createElement('textarea');
      area.id = 'pos-spell-probe';
      area.style.cssText = 'position:fixed;top:10px;left:10px;width:400px;height:80px;z-index:99999';
      doc.body.appendChild(area);
    });
    const area = page.locator('#pos-spell-probe');
    await area.click();
    await page.keyboard.type('bonjour la maizon ');
    // Le correcteur travaille en tâche de fond : on attend que le mot soit marqué.
    await expect
      .poll(
        async () => {
          await area.dblclick({ position: { x: 90, y: 12 } });
          await area.click({ button: 'right', position: { x: 90, y: 12 } });
          await page.keyboard.press('Escape');
          return app.evaluate(() => (globalThis as { __posSpell?: { word: string; suggestions: string[] }[] }).__posSpell!.find((p) => p.word === 'maizon') ?? null);
        },
        { timeout: 20_000, intervals: [500, 1000] },
      )
      .toMatchObject({ word: 'maizon', suggestions: expect.arrayContaining(['maison']) });
  } finally {
    await app.close();
  }
});
